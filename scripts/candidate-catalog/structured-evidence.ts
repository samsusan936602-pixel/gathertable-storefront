export type StructuredEvidenceEntry = {
  label: unknown;
  value: unknown;
};

export type StructuredEvidence = {
  material?: string;
  dimensions?: { value: string };
  weight?: string;
  packageContents?: string;
  compatibility?: string[];
};

const normalizedText = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized || undefined;
};

/** Maps only explicitly supported label/value evidence into candidate product fields. */
export function extractStructuredEvidence(entries: Iterable<StructuredEvidenceEntry>): StructuredEvidence {
  const evidence: StructuredEvidence = {};

  for (const entry of entries) {
    const observedLabel = normalizedText(entry.label)?.replace(/:$/, "").trim();
    const label = observedLabel?.toLowerCase();
    const value = normalizedText(entry.value);
    if (!label || !value) continue;

    if (label === "material" || label === "materials") evidence.material ??= value;
    else if (label === "dimension" || label === "dimensions" || label === "size") evidence.dimensions ??= { value };
    else if (label === "weight") evidence.weight ??= value;
    else if (label === "package contents" || label === "contents" || label === "includes") evidence.packageContents ??= value;
    else if (label === "compatibility" || /\bcapacity\b/.test(label)) {
      const compatibility = label === "compatibility"
        ? value
        : label === "capacity"
          ? `Capacity: ${value}`
          : `Capacity: ${observedLabel}: ${value}`;
      evidence.compatibility ??= [];
      if (!evidence.compatibility.includes(compatibility)) evidence.compatibility.push(compatibility);
    }
  }

  return evidence;
}
