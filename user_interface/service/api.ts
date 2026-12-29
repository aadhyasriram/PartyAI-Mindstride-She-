const API_URL = "http://localhost:3000/api";

export async function scanDatabase() {
    const response = await fetch(`${API_URL}/scan`, {
        method: "POST",
    });

    if (!response.ok) {
        throw new Error("Database scan failed");
    }

    return await response.json();
}