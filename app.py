
import os
from ai_summary import generate_ai_summary
import json
import pandas as pd
from flask import Flask, jsonify, request
from flask_cors import CORS

from excel_parser import (
    excel_bytes_to_sqlite,
    get_alert_decisions,
    get_baselines,
    get_patients_json,
)

from send_email import send_email, priority_key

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

    if "file" not in request.files:
        return jsonify({"error": "No file uploaded"}), 400

    excel_bytes = request.files["file"].read()

    conn = excel_bytes_to_sqlite(excel_bytes)

    try:
        patients = get_patients_json(conn)

        summaries = []

        for patient in patients:
            facts = patient.get("alertFacts", [])
            symptoms = patient.get("symptoms", [])

            if not facts:
                summaries.append({
                    "id": patient["id"],
                    "summary": "No factual alert information available."
                })
                continue

            summary = generate_ai_summary(facts, symptoms)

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
if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5001, debug=True)
