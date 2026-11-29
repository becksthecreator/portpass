"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState } from "react";
import { BOOKING_PHOTO_UPLOAD_BYTES } from "@/lib/bookings/quote";

// Photos of the job on a booking request (29 Nov 2026). The customer picks
// up to 5; each is made smaller on the phone before it is sent (a photo
// straight off a camera is often 5-10 MB), then re-made again on the server,
// where where and when it was taken is stripped out. They're private: only
// the business and the customer's own link see them.

const EDGE = 2048;

async function shrink(file: File): Promise<Blob> {
  if (file.type === "image/jpeg" && file.size <= 1_500_000) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob ?? file;
  } catch {
    // A photo this browser can't draw (an iPhone's HEIC on some): sent as it
    // is, and the server converts it if it fits.
    return file;
  }
}

// Sends the photos one at a time. Returns how many arrived, and the first
// thing that went wrong, if anything did.
export async function uploadRequestPhotos(token: string, files: File[], onProgress: (done: number) => void): Promise<{ sent: number; error: string | null }> {
  let sent = 0;
  for (const file of files) {
    const blob = await shrink(file);
    if (blob.size > BOOKING_PHOTO_UPLOAD_BYTES) return { sent, error: `${file.name || "A photo"} is too big to send. Choose a smaller one.` };
    const form = new FormData();
    form.append("photo", blob, "photo.jpg");
    try {
      const response = await fetch(`/api/bookings/${token}/photos`, { method: "POST", body: form });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        return { sent, error: data.error ?? "A photo couldn't be sent." };
      }
    } catch {
      return { sent, error: "We couldn't reach PortPass to send a photo. Check your connection." };
    }
    sent += 1;
    onProgress(sent);
  }
  return { sent, error: null };
}

// The picker: chosen photos as small previews, each with Remove.
export function PhotoPicker({ files, onChange, max, disabled }: { files: File[]; onChange: (files: File[]) => void; max: number; disabled?: boolean }) {
  const inputId = useId();
  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);
  const room = max - files.length;

  return (
    <div className="bkg-photos">
      {files.length > 0 && (
        <ul className="bkg-photo-grid" aria-label="Photos you've chosen">
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`}>
              {/* A preview of the customer's own file, never uploaded as it is. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previews[index]} alt={`Photo ${index + 1}`} />
              <button type="button" className="auth-text-button" disabled={disabled} onClick={() => onChange(files.filter((_, i) => i !== index))}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      {room > 0 && (
        <label className="bkg-photo-add" htmlFor={inputId}>
          <span>{files.length === 0 ? "Add photos" : "Add another photo"}</span>
          <small>Up to {max} photos{files.length > 0 ? ` (${room} more)` : ""}. They help the business quote. Only the business sees them.</small>
          <input
            id={inputId}
            type="file"
            accept="image/*"
            multiple
            disabled={disabled}
            onChange={(event) => {
              const picked = Array.from(event.target.files ?? []).filter((file) => file.type.startsWith("image/") || /\.(heic|heif)$/i.test(file.name));
              onChange([...files, ...picked].slice(0, max));
              event.target.value = "";
            }}
          />
        </label>
      )}
    </div>
  );
}

// On the customer's own page: add photos to a request after sending it.
export function AddRequestPhotos({ token, room }: { token: string; room: number }) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");

  async function send() {
    if (busy || files.length === 0) return;
    setBusy(true);
    setError("");
    setProgress(0);
    const result = await uploadRequestPhotos(token, files, setProgress);
    setBusy(false);
    if (result.error) setError(result.error);
    setFiles(files.slice(result.sent));
    if (result.sent > 0) router.refresh();
  }

  return (
    <div className="bkg-photos-send">
      <PhotoPicker files={files} onChange={setFiles} max={room} disabled={busy} />
      {files.length > 0 && (
        <button className="paypage-btn is-solid" type="button" disabled={busy} onClick={() => void send()}>
          {busy ? `Sending ${Math.min(progress + 1, files.length)} of ${files.length}…` : files.length === 1 ? "Send this photo" : `Send ${files.length} photos`}
        </button>
      )}
      {error && <p className="paypage-error" role="alert">{error}</p>}
    </div>
  );
}
