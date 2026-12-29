import io
import re
import sqlite3
from dataclasses import dataclass
from enum import Enum

import pandas as pd


def clean_name(name: str) -> str:
    return (
        str(name)
        .strip()
        .lower()
        .replace(" ", "_")
        .replace("-", "_")
        .replace("(", "")
        .replace(")", "")
    )


def excel_bytes_to_sqlite(file_bytes: bytes) -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:")
    excel_io = io.BytesIO(file_bytes)
    xls = pd.ExcelFile(excel_io)

    for sheet in xls.sheet_names:
        df = pd.read_excel(excel_io, sheet_name=sheet)
        df.columns = [clean_name(c) for c in df.columns]

        for col in df.select_dtypes(include=["datetime64[ns]", "datetimetz"]).columns:
            df[col] = df[col].dt.strftime("%Y-%m-%d")

        # Keep blanks as SQL NULL rather than converting them to 0
        df = df.where(pd.notna(df), None)
        df.to_sql(clean_name(sheet), conn, if_exists="replace", index=False)

    return conn


class AlertType(str, Enum):
    NONE = "none"
    PAIN = "pain"
    MOOD = "mood"
    SLEEP = "sleep"
    EMERGENCY = "emergency"


@dataclass(frozen=True)
class AlertDecision:
    id: str
    should_alert: bool
    alert_type: AlertType

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "should_alert": self.should_alert,
            "alert_type": self.alert_type.value,
        }


EMERGENCY_PATTERNS = {
    AlertType.EMERGENCY: (
        re.compile(r"(?<!\w)chest\s+pain(?!\w)", re.IGNORECASE),
        re.compile(r"(?<!\w)can't\s+breathe(?!\w)", re.IGNORECASE),
        re.compile(r"(?<!\w)fainted(?!\w)", re.IGNORECASE),
    )
}


def get_baselines(conn: sqlite3.Connection) -> pd.DataFrame:
    return pd.read_sql(
        """
        WITH ranked AS (
            SELECT
                patient,
                date,
                mood_1_to_5,
                pain_0_to_10,
                sleep_hours,
                ROW_NUMBER() OVER (
                    PARTITION BY patient
                    ORDER BY date
                ) AS checkin_num
            FROM check_ins
        )
        SELECT
            patient,
            ROUND(AVG(mood_1_to_5), 2) AS usual_mood,
            ROUND(AVG(pain_0_to_10), 2) AS usual_pain,
            ROUND(AVG(sleep_hours), 2) AS usual_sleep
        FROM ranked
        WHERE checkin_num <= 3
        GROUP BY patient
        ORDER BY patient;
        """,
        conn,
    )


def get_alert_decisions(conn: sqlite3.Connection) -> list[AlertDecision]:
    rows = pd.read_sql(
        """
        WITH ranked AS (
            SELECT
                patient,
                date,
                mood_1_to_5,
                pain_0_to_10,
                sleep_hours,
                symptoms,
                ROW_NUMBER() OVER (
                    PARTITION BY patient
                    ORDER BY date
                ) AS checkin_num
            FROM check_ins
        ),
        baselines AS (
            SELECT
                patient,
                AVG(mood_1_to_5) AS usual_mood,
                AVG(pain_0_to_10) AS usual_pain,
                AVG(sleep_hours) AS usual_sleep
            FROM ranked
            WHERE checkin_num <= 3
            GROUP BY patient
        ),
        sequenced AS (
            SELECT
                r.patient,
                r.date,
                r.mood_1_to_5,
                r.pain_0_to_10,
                r.sleep_hours,
                r.symptoms,
                r.checkin_num,
                b.usual_mood,
                b.usual_pain,
                b.usual_sleep,
                LAG(r.sleep_hours) OVER (
                    PARTITION BY r.patient
                    ORDER BY r.date
                ) AS previous_sleep,
                CASE
                    WHEN r.checkin_num > 3
                        AND r.pain_0_to_10 - b.usual_pain >= 3
                    THEN 1 ELSE 0
                END AS pain_alert,
                CASE
                    WHEN r.checkin_num > 3
                        AND b.usual_mood - r.mood_1_to_5 >= 2
                    THEN 1 ELSE 0
                END AS mood_alert,
                CASE
                    WHEN r.checkin_num > 3
                        AND r.sleep_hours <= b.usual_sleep - 2.5
                        AND LAG(r.sleep_hours) OVER (
                            PARTITION BY r.patient
                            ORDER BY r.date
                        ) <= b.usual_sleep - 2.5
                    THEN 1 ELSE 0
                END AS sleep_alert
            FROM ranked r
            JOIN baselines b ON b.patient = r.patient
        )
        SELECT
            patient,
            date,
            symptoms,
            pain_alert,
            mood_alert,
            sleep_alert
        FROM sequenced
        ORDER BY patient, date;
        """,
        conn,
    )

    decisions = []
    for row in rows.itertuples(index=False):
        checkin_id = f"{row.patient}|{row.date}"
        triggered_types = []

        if row.pain_alert:
            triggered_types.append(AlertType.PAIN)
        if row.mood_alert:
            triggered_types.append(AlertType.MOOD)
        if row.sleep_alert:
            triggered_types.append(AlertType.SLEEP)

        symptoms = "" if row.symptoms is None else str(row.symptoms)
        if any(pattern.search(symptoms) for pattern in EMERGENCY_PATTERNS[AlertType.EMERGENCY]):
            triggered_types.append(AlertType.EMERGENCY)

        if triggered_types:
            decisions.extend(
                AlertDecision(checkin_id, True, alert_type)
                for alert_type in triggered_types
            )
        else:
            decisions.append(AlertDecision(checkin_id, False, AlertType.NONE))

    return decisions