/** A person's profile photo, or their initial on a soft circle (feature 36). Decorative next to a visible name. */
export function Avatar({ name, image, size = 32 }: { name: string; image: string | null; size?: number }) {
  const style = { width: size, height: size };
  if (image)
    // eslint-disable-next-line @next/next/no-img-element -- a small data URL from the profile, not a remote image
    return <img src={image} alt="" aria-hidden style={style} className="shrink-0 rounded-full object-cover" />;
  return (
    <span
      aria-hidden
      style={{ ...style, fontSize: Math.max(11, Math.round(size * 0.42)) }}
      className="grid shrink-0 place-items-center rounded-full bg-accent-soft font-semibold text-accent-strong"
    >
      {name.trim().slice(0, 1).toUpperCase() || "?"}
    </span>
  );
}
