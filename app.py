import json

from flask import Flask, jsonify, request
from flask_cors import CORS
app = Flask(__name__)
CORS(app)
from excel_parser import (
    excel_bytes_to_sqlite,
    get_alert_decisions,
    get_baselines,
    get_patients_json,
)
import pandas as pd

app = Flask(__name__)


@app.post("/api/upload-checkins")
def upload_checkins():
    if "file" not in request.files:
        return jsonify({"error": "No file uploaded"}), 400

    conn = excel_bytes_to_sqlite(request.files["file"].read())
    try:
        tables = pd.read_sql(
            "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;",
            conn,
        )["name"].tolist()
        baselines = get_baselines(conn)
        alert_decisions = get_alert_decisions(conn)
        patients = get_patients_json(conn)

        return jsonify(
            {
                "status": "ok",
                "tables": tables,
                "baselines": json.loads(
                    baselines.to_json(orient="records", date_format="iso")
                ),
                "alert_decisions": [
                    decision.to_dict() for decision in alert_decisions
                ],
                "patients": patients,
            }
        )
    finally:
        conn.close()


if __name__ == "__main__":
    app.run(debug=True)
