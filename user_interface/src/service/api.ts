
import type { ScanResponse } from "../types";

const API_URL = "http://127.0.0.1:5000";


export async function scanDatabase(file: File): Promise<ScanResponse> {
    const formData = new FormData();
    formData.append("file", file);

    try {
        console.log("Sending database file...");

        const response = await fetch(`${API_URL}/api/upload-checkins`, {
            method: "POST",
            body: formData,
        });

        console.log("Response received:", response.status);

        const text = await response.text();
        console.log("Raw response:", text);

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${text}`);
        }

        const data: ScanResponse = JSON.parse(text);

        if (data.status !== "ok") {
            throw new Error("Invalid scan response");
        }

        return data;
    } catch (error) {
        console.error("SCAN ERROR:", error);
        throw error;
    }
}

export async function generateSummary(
    facts: string[],
    symptoms: string[] = []
): Promise<string> {
    const response = await fetch(`${API_URL}/api/generate-summary`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ facts, symptoms }),
    });

    if (!response.ok) {
        throw new Error("Failed to generate summary");
    }

    const data = await response.json();
    return data.summary;
}
