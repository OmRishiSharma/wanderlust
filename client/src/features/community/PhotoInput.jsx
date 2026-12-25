import { sized } from "../../utils/format.js";

// Chooses new photos and marks stored ones for removal.
export default function PhotoInput({ id, existing = [], removed, onRemoved, onFiles, max }) {
    const toggle = (key) => onRemoved(removed.includes(key) ? removed.filter((k) => k !== key) : [...removed, key]);
    return (
        <div className="field">
            {existing.length > 0 && (
                <ul className="thumbs" aria-label="Current photos">
                    {existing.map((image, i) => (
                        <li key={image.id}>
                            <img src={sized(image.url, 200)} alt="" />
                            <label className="checks">
                                <input type="checkbox" checked={removed.includes(image.id)} onChange={() => toggle(image.id)} /> Remove photo {i + 1}
                            </label>
                        </li>
                    ))}
                </ul>
            )}
            <label htmlFor={id}>Photos (up to {max}, 5 MB each)</label>
            <input id={id} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => onFiles([...e.target.files])} />
        </div>
    );
}

export function Photos({ images, alt }) {
    if (!images.length) return null;
    return (
        <ul className="post-photos">
            {images.map((image, i) => (
                <li key={image.id}>
                    <a href={image.url} target="_blank" rel="noopener noreferrer">
                        <img src={sized(image.url, 600)} alt={`${alt}, photo ${i + 1}`} loading="lazy" />
                    </a>
                </li>
            ))}
        </ul>
    );
}

export function formWith(fields, files, removed) {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    for (const file of files) form.append("images", file);
    for (const key of removed) form.append("remove", key);
    return form;
}
