
import os
import hmac
from send_email import reset_demo
from ai_summary import generate_ai_summary
import json
import pandas as pd
from flask import Flask, jsonify, request
from flask_cors import CORS
from send_email import get_resolved_alert_ids
from send_email import reset_demo

from excel_parser import (
    excel_bytes_to_sqlite,
    get_alert_decisions,
    get_baselines,
    get_patients_json,
)

from send_email import (
    send_email, 
    priority_key, 
    make_summary,
    get_alert_id,
    resolve_email,
)

app = Flask(__name__)
CORS(app)


@app.post("/api/upload-checkins")
def upload_checkins():

    if "file" not in request.files:
        return jsonify({"error": "No file uploaded"}), 400

    conn = excel_bytes_to_sqlite(
        request.files["file"].read()
    )

    try:
        tables = pd.read_sql(
            "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;",
            conn,
        )["name"].tolist()

        baselines = get_baselines(conn)
        alert_decisions = get_alert_decisions(conn)
        patients = get_patients_json(conn)

        for patient in patients:
            patient["alertId"] = get_alert_id(patient)

        emails_sent = 0

        if request.form.get("send_emails") == "true":
            for patient in sorted(
                patients,
                key=priority_key,
                reverse=True
            ):
                if send_email(patient):
                    emails_sent += 1

        return jsonify(
            {
                "status": "ok",
                "tables": tables,
                "baselines": json.loads(
                    baselines.to_json(
                        orient="records",
                        date_format="iso"
                    )
                ),
                "alert_decisions": [
                    decision.to_dict()
                    for decision in alert_decisions
                ],
                "patients": patients,
                "emails_sent": emails_sent,
            }
        )

    finally:
        conn.close()


@app.post("/api/generate-summary")
def generate_summary():
    if os.getenv("GEMINI_DEMO") != "1":
        return jsonify({"error": "Demo mode disabled"}), 403

    if "file" in request.files:
        conn = excel_bytes_to_sqlite(
            request.files["file"].read()
        )

        try:
            patients = get_patients_json(conn)
            summaries = []

            for patient in patients:
                by_date = {
                    c["date"]: c
                    for c in patient["checkIns"]
                }

                if patient["status"] == "No alert":
                    summary = "No alert recorded."

                elif patient["status"] == "Incomplete":
                    summary = patient["alertReason"]

                else:
                    summary = make_summary(patient, by_date)

                summaries.append({
                    "id": patient["id"],
                    "summary": summary
                })

            return jsonify({
                "status": "ok",
                "summaries": summaries
            })

        finally:
            conn.close()

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid request"}), 400

    facts = data.get("facts", [])
    symptoms = data.get("symptoms", [])

    if not isinstance(facts, list) or not facts:
        return jsonify({"error": "Invalid facts"}), 400

    if not isinstance(symptoms, list):
        return jsonify({"error": "Invalid symptoms"}), 400

    if not all(isinstance(s, str) for s in facts + symptoms):
        return jsonify({"error": "Invalid statement"}), 400

    return jsonify({
        "status": "ok",
        "summary": generate_ai_summary(facts, symptoms)
    })



@app.post("/api/resolve-alert")
def resolve_alert():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "error": "Invalid request"
        }), 400

    alert_id = data.get("alertId")

    if not isinstance(alert_id, str) or not alert_id.strip():
        return jsonify({
            "error": "Missing alertId"
        }), 400

    try:
        resolve_email(alert_id)

        return jsonify({
            "status": "ok",
            "message": "Alert resolved and email deleted.",
            "alertId": alert_id
        })

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 404

    except Exception:
        app.logger.exception("Could not resolve alert")

        return jsonify({
            "error": "Could not resolve the alert."
        }), 500


@app.get("/api/resolved-alerts")
def resolved_alerts():
    return jsonify({
        "status": "ok",
        "resolvedAlertIds": get_resolved_alert_ids()
    })


@app.post("/api/reset-demo")
def reset_demo_endpoint():
    expected_password = os.getenv(
        "DEMO_RESET_PASSWORD", ""
    )

    if not expected_password:
        return jsonify({
            "error": "Demo reset is disabled."
        }), 503

    auth = request.authorization

    if (
        not auth
        or auth.type != "basic"
        or auth.username != "mindstride"
        or not hmac.compare_digest(
            (auth.password or "").encode("utf-8"),
            expected_password.encode("utf-8")
        )
    ):
        return jsonify({
            "error": "Unauthorized."
        }), 401

    if request.headers.get("X-Demo-Reset") != "true":
        return jsonify({
            "error": "Reset confirmation required."
        }), 400

    try:
        reset_demo()

        return jsonify({
            "status": "ok",
            "message": "Demo reset successfully."
        })

    except Exception:
        app.logger.exception("Demo reset failed")

        return jsonify({
            "error": "Could not reset demo."
        }), 500


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5001,
        debug=True
    )
