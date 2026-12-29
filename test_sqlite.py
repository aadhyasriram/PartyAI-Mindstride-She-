import sqlite3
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


def excel_path_to_sqlite(filepath: str) -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:")
    xls = pd.ExcelFile(filepath)

    for sheet in xls.sheet_names:
        df = pd.read_excel(filepath, sheet_name=sheet)
        df.columns = [clean_name(c) for c in df.columns]

        for col in df.select_dtypes(include=["datetime64[ns]", "datetimetz"]).columns:
            df[col] = df[col].dt.strftime("%Y-%m-%d")

        # Keep blanks as SQL NULL rather than turning them into 0
        df = df.where(pd.notna(df), None)
        df.to_sql(clean_name(sheet), conn, if_exists="replace", index=False)

    return conn


if __name__ == "__main__":
    conn = excel_path_to_sqlite("Project 5 sample data.xlsx")
    try:
        tables = pd.read_sql(
            "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;",
            conn,
        )
        print("Tables in SQLite:")
        print(tables.to_string(index=False))

        baselines = pd.read_sql(
            """
            WITH ranked AS (
                SELECT
                    patient,
                    date,
                    mood_1_to_5,
                    pain_0_to_10,
                    sleep_hours,
                    symptoms,
                    ROW_NUMBER() OVER (PARTITION BY patient ORDER BY date) AS checkin_num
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
        print("\nBaselines (first 3 check-ins per patient):")
        print(baselines.to_string(index=False))
    finally:
        conn.close()