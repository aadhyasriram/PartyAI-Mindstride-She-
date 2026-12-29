
import type { ScanResponse } from "../types";

const API_URL = "http://127.0.0.1:5000";

export async function scanDatabase() {
    const response = await fetch(`${API_URL}/api/upload-checkins`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            scan_all: true
        })
    });

    if (!response.ok) {
        throw new Error("Database scan failed");
    }

    const data: ScanResponse = await response.json();

    if (data.status !== "ok") {
        throw new Error("Invalid scan response");
    }

    return data.patients;
}
