

import type { ScanResponse } from "../types";

const API_URL = import.meta.env.VITE_API_URL;
const AI_API_URL = import.meta.env.VITE_AI_API_URL;


export async function scanDatabase(
        file: File,
        sendEmails?: boolean
    ): Promise<ScanResponse> {
    const formData = new FormData();
    formData.append("file", file);
    if (sendEmails !== undefined) {
        formData.append("send_emails", String(sendEmails));
    }

    try {
        console.log("Sending database file...");

        const response = await fetch(
            `${API_URL}/api/upload-checkins`,
            {
                method: "POST",
                body: formData,
            }
        );

        console.log("Response received:", response.status);

        const text = await response.text();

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
    file: File
): Promise<Record<string, string>> {
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch(
        `${AI_API_URL}/api/generate-summary`,
        {
            method: "POST",
            body: formData,
        }
    );

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`HTTP ${response.status}: ${error}`);
    }

    const data = await response.json();

    return Object.fromEntries(
        data.summaries.map(
            (item: { id: string; summary: string }) => [
                item.id,
                item.summary
            ]
        )
    );
}


export async function resolveAlert(
    alertId: string
): Promise<void> {
    const response = await fetch(
        `${AI_API_URL}/api/resolve-alert`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ alertId }),
        }
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(
            data.error || "Failed to resolve alert."
        );
    }

    if (data.status !== "ok") {
        throw new Error(
            "Backend did not confirm alert resolution."
        );
    }
}


export async function sendAlertEmails(
    file: File
): Promise<Record<string, string>> {
    const formData = new FormData();

    formData.append("file", file);
    formData.append("send_emails", "true");

    const response = await fetch(
        `${AI_API_URL}/api/upload-checkins`,
        {
            method: "POST",
            body: formData,
        }
    );

    const text = await response.text();

    if (!response.ok) {
        throw new Error(
            `Email request failed: HTTP ${response.status}: ${text}`
        );
    }

    const data = JSON.parse(text);

    if (data.status !== "ok") {
        throw new Error(
            "Backend did not complete the email request."
        );
    }

    return Object.fromEntries(
        data.patients
            .filter(
                (patient: {
                    id: string;
                    alertId?: string
                }) => patient.alertId
            )
            .map(
                (patient: {
                    id: string;
                    alertId: string
                }) => [
                    patient.id,
                    patient.alertId,
                ]
            )
    );
}


export async function getResolvedAlertIds(): Promise<string[]> {
    const response = await fetch(
        `${AI_API_URL}/api/resolved-alerts`,
        {
            method: "GET",
            cache: "no-store"
        }
    );

    if (!response.ok) {
        throw new Error(
            "Could not retrieve resolved alerts."
        );
    }

    const data = await response.json();

    if (
        data.status !== "ok" ||
        !Array.isArray(data.resolvedAlertIds) ||
        !data.resolvedAlertIds.every(
            (id: unknown) => typeof id === "string"
        )
    ) {
        throw new Error(
            "Invalid resolved alerts response."
        );
    }

    return data.resolvedAlertIds;
}
