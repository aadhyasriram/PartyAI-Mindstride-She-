from excel_parser import excel_bytes_to_sqlite, get_alerts_by_patient


WORKBOOK = "Project 5 sample data.xlsx"


with open(WORKBOOK, "rb") as workbook:
    conn = excel_bytes_to_sqlite(workbook.read())

try:
    alerts_by_patient = get_alerts_by_patient(conn)

    for patient, alerts in alerts_by_patient.items():
        print(f"\n{patient}:")

        if not alerts:
            print("  No alerts")
            continue

        for alert in alerts:
            date = alert.id.split("|", 1)[1]
            print(f"  {date}: {alert.alert_type.value}")
finally:
    conn.close()
