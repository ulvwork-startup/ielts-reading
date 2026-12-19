"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveProfileAction } from "@/app/profile/actions";
import { Avatar } from "./avatar";

const SIDE = 256;

/** Crops a photo to a centred square and shrinks it to a 256 px JPEG data URL in the browser. */
async function toAvatar(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIDE, SIDE);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

const field = "mt-1 block w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink focus:border-accent focus:outline-none";

export function ProfileForm({
  initial,
}: {
  initial: { name: string; bio: string; school: string; image: string | null; role: "student" | "teacher" };
}) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [bio, setBio] = useState(initial.bio);
  const [school, setSchool] = useState(initial.school);
  const [image, setImage] = useState<string | null>(initial.image);
  const [imageChanged, setImageChanged] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);

  // A photo chosen before the page finished loading (slow phone) fired no React change event: pick it up.
  useEffect(() => {
    const early = fileInput.current?.files?.[0];
    if (early) void pick(early);
  }, []);

  async function pick(file: File | undefined) {
    if (!file) return;
    try {
      setImage(await toAvatar(file));
      setImageChanged(true);
      setMessage(null);
    } catch {
      setMessage({ ok: false, text: "This photo could not be opened. Try a JPEG or PNG." });
    }
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    start(async () => {
      const r = await saveProfileAction({ name, bio, school, ...(imageChanged ? { image } : {}) });
      if (!r.ok) return setMessage({ ok: false, text: r.error });
      setImageChanged(false);
      setMessage({ ok: true, text: "Saved." });
      // The header shows the name and photo too.
      router.refresh();
    });
  }

  return (
    <form onSubmit={save} className="space-y-5" aria-label="Edit profile">
      <div className="flex items-center gap-4">
        <Avatar name={name} image={image} size={72} />
        <div className="flex flex-wrap gap-2">
          <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id="profile-photo" onChange={(e) => pick(e.target.files?.[0])} />
          <label htmlFor="profile-photo" className="inline-flex h-10 cursor-pointer items-center rounded-full border border-ink px-4 text-sm font-medium text-ink">
            {image ? "Change photo" : "Add a photo"}
          </label>
          {image && (
            <button
              type="button"
              onClick={() => {
                setImage(null);
                setImageChanged(true);
                if (fileInput.current) fileInput.current.value = "";
              }}
              className="h-10 px-2 text-sm text-muted hover:text-danger"
            >
              Remove photo
            </button>
          )}
        </div>
      </div>
      <label className="block text-sm font-medium text-ink">
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required className={field} />
      </label>
      {initial.role === "teacher" && (
        <label className="block text-sm font-medium text-ink">
          School or institution
          <input value={school} onChange={(e) => setSchool(e.target.value)} maxLength={100} placeholder="e.g. Baku English Centre" className={field} />
        </label>
      )}
      <label className="block text-sm font-medium text-ink">
        About you
        <textarea
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          maxLength={300}
          rows={3}
          placeholder={initial.role === "teacher" ? "What you teach, how long you have taught IELTS" : "Why you are taking IELTS, what you want to improve"}
          className={field}
        />
        <span className="mt-1 block text-xs font-normal text-muted">{bio.length}/300</span>
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className="inline-flex h-11 items-center rounded-full bg-ink px-6 font-semibold text-highlight disabled:opacity-40">
          {pending ? "Saving…" : "Save profile"}
        </button>
        {message && (
          <p role={message.ok ? "status" : "alert"} className={`text-sm ${message.ok ? "text-success" : "text-danger"}`}>
            {message.text}
          </p>
        )}
      </div>
    </form>
  );
}
