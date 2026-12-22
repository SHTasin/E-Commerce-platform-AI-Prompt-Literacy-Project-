"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  Camera,
  ImagePlus,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { Link } from "@/i18n/routing";
import { formatPaisaToBdt, toBengaliDigits } from "@/lib/format";

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES: ReadonlySet<string> = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const COPY = {
  en: {
    dropTitle: "Drop a photo here",
    dropTitleActive: "Release to search",
    dropHint:
      "A saree, panjabi, kurti or a close-up of the fabric works best.",
    browse: "Choose a photo",
    change: "Choose another photo",
    accepted: "JPEG, PNG or WebP · up to 5 MB",
    previewEmpty:
      "Your selected photo appears here. It is only sent to Haat when you search, and never saved to disk.",
    previewAlt: "Preview of the photo you selected",
    searching: "Reading the photo and matching the Haat catalog…",
    searchAgain: "Search this photo again",
    retry: "Try again",
    resultsTitle: "Closest Haat pieces",
    resultsCount: (count: number) =>
      `${count} match${count === 1 ? "" : "es"}`,
    heuristicChip: "Heuristic match",
    heuristicNote:
      "Matches use a privacy-first filename keyword heuristic over active, approved catalog pieces. Your photo is read in memory only and never written to disk.",
    emptyTitle: "No close match yet",
    emptyBody:
      "Try a filename that names the fabric or craft, or upload a clearer photo.",
    errorGeneric: "We could not read that photo. Please try another image.",
    errorType: "Use a JPEG, PNG or WebP image.",
    errorTooLarge: "That photo is larger than 5 MB. Choose a smaller file.",
    errorInvalid:
      "That photo could not be accepted. Try a different JPEG, PNG or WebP file.",
    errorRateLimited:
      "Too many photo searches. Please wait a minute and try again.",
    privacy: "Photos are checked in memory and never written to disk.",
    viewPiece: "View piece",
    categoryFallback: "Haat catalog",
  },
  bn: {
    dropTitle: "এখানে ছবি ছেড়ে দিন",
    dropTitleActive: "ছেড়ে দিলেই খোঁজা শুরু",
    dropHint:
      "শাড়ি, পাঞ্জাবি, কুর্তি বা কাপড়ের কাছের ছবি সবচেয়ে ভালো কাজ করে।",
    browse: "ছবি বাছুন",
    change: "অন্য ছবি বাছুন",
    accepted: "JPEG, PNG বা WebP · সর্বোচ্চ ৫ MB",
    previewEmpty:
      "আপনার বাছাই করা ছবি এখানে দেখা যাবে। খোঁজার সময় ছাড়া এটি Haat-এ পাঠানো হয় না এবং ডিস্কে সংরক্ষণ করা হয় না।",
    previewAlt: "আপনার বাছাই করা ছবির প্রিভিউ",
    searching: "ছবি পড়ে Haat ক্যাটালগে মিল খোঁজা হচ্ছে…",
    searchAgain: "এই ছবি দিয়ে আবার খুঁজুন",
    retry: "আবার চেষ্টা করুন",
    resultsTitle: "সবচেয়ে কাছের Haat পণ্য",
    resultsCount: (count: number) =>
      `${toBengaliDigits(String(count))}টি মিল`,
    heuristicChip: "হিউরিস্টিক মিল",
    heuristicNote:
      "সক্রিয় ও অনুমোদিত পণ্যের ওপর ফাইলনেম-কি ওয়ার্ড হিউরিস্টিক দিয়ে মিল দেখা হয়। আপনার ছবি শুধু মেমরিতে পড়া হয়, ডিস্কে লেখা হয় না।",
    emptyTitle: "এখনও কাছাকাছি মিল নেই",
    emptyBody:
      "কাপড় বা কারুশিল্পের নামসহ ফাইলনেম দিয়ে চেষ্টা করুন, অথবা আরও পরিষ্কার ছবি আপলোড করুন।",
    errorGeneric: "ছবিটি পড়া যায়নি। অন্য একটি ছবি দিয়ে চেষ্টা করুন।",
    errorType: "JPEG, PNG বা WebP ছবি ব্যবহার করুন।",
    errorTooLarge: "ছবিটি ৫ MB-এর বেশি। ছোট ফাইল বাছুন।",
    errorInvalid:
      "ছবিটি গ্রহণ করা যায়নি। অন্য JPEG, PNG বা WebP ফাইল চেষ্টা করুন।",
    errorRateLimited:
      "অনেকবার ছবি খোঁজা হয়েছে। এক মিনিট অপেক্ষা করে আবার চেষ্টা করুন।",
    privacy: "ছবি শুধু মেমরিতে যাচাই হয়, ডিস্কে সংরক্ষণ করা হয় না।",
    viewPiece: "পণ্য দেখুন",
    categoryFallback: "Haat ক্যাটালগ",
  },
} as const;

interface VisualMatch {
  id: string;
  slug: string;
  titleEn: string;
  titleBn: string;
  pricePaisa: number;
  heroUrl: string;
  categorySlug: string;
  categoryNameEn: string;
  categoryNameBn: string;
  makerEn: string;
  makerBn: string;
}

interface VisualSearchResult {
  matches: VisualMatch[];
  note: string;
}

function parseVisualSearchResponse(payload: unknown): VisualSearchResult | null {
  if (typeof payload !== "object" || payload === null) return null;
  const record = payload as Record<string, unknown>;
  if (!Array.isArray(record.matches)) return null;

  const matches: VisualMatch[] = [];
  for (const entry of record.matches) {
    if (typeof entry !== "object" || entry === null) continue;
    const item = entry as Record<string, unknown>;

    if (
      typeof item.id !== "string" ||
      typeof item.slug !== "string" ||
      typeof item.titleEn !== "string" ||
      typeof item.titleBn !== "string" ||
      typeof item.pricePaisa !== "number" ||
      typeof item.heroUrl !== "string" ||
      typeof item.categorySlug !== "string" ||
      typeof item.categoryNameEn !== "string" ||
      typeof item.categoryNameBn !== "string"
    ) {
      continue;
    }

    matches.push({
      id: item.id,
      slug: item.slug,
      titleEn: item.titleEn,
      titleBn: item.titleBn,
      pricePaisa: item.pricePaisa,
      heroUrl: item.heroUrl,
      categorySlug: item.categorySlug,
      categoryNameEn: item.categoryNameEn,
      categoryNameBn: item.categoryNameBn,
      makerEn: typeof item.makerEn === "string" ? item.makerEn : "",
      makerBn: typeof item.makerBn === "string" ? item.makerBn : "",
    });
  }

  return {
    matches,
    note: typeof record.note === "string" ? record.note : "",
  };
}

export function VisualSearchClient({ locale }: { locale: "en" | "bn" }) {
  const c = COPY[locale];
  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [matches, setMatches] = useState<VisualMatch[]>([]);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const runSearch = useCallback(
    async (file: File) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setError(null);
      setHasSearched(false);
      setMatches([]);
      setNote("");

      try {
        const body = new FormData();
        body.append("image", file);

        const response = await fetch("/api/search/visual", {
          method: "POST",
          body,
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });

        const payload: unknown = await response.json().catch(() => null);

        if (!response.ok) {
          if (response.status === 429) {
            setError(c.errorRateLimited);
          } else if (response.status === 413) {
            setError(c.errorTooLarge);
          } else if (response.status === 400 || response.status === 415) {
            setError(c.errorInvalid);
          } else {
            setError(c.errorGeneric);
          }
          return;
        }

        const parsed = parseVisualSearchResponse(payload);
        if (!parsed) {
          setError(c.errorGeneric);
          return;
        }

        setMatches(parsed.matches);
        setNote(parsed.note);
        setHasSearched(true);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(c.errorGeneric);
      } finally {
        if (abortRef.current === controller) {
          setLoading(false);
        }
      }
    },
    [c.errorGeneric, c.errorInvalid, c.errorRateLimited, c.errorTooLarge]
  );

  const acceptFile = useCallback(
    (file: File | null | undefined) => {
      if (!file) return;

      // Some browsers leave `type` empty even for valid images; let the
      // server's magic-byte check decide in that case.
      if (file.type && !ACCEPTED_TYPES.has(file.type)) {
        setError(c.errorType);
        return;
      }

      if (file.size <= 0) {
        setError(c.errorInvalid);
        return;
      }

      if (file.size > MAX_BYTES) {
        setError(c.errorTooLarge);
        return;
      }

      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      void runSearch(file);
    },
    [c.errorInvalid, c.errorTooLarge, c.errorType, runSearch]
  );

  const openPicker = useCallback(() => {
    inputRef.current?.click();
  }, []);

  return (
    <div className="mt-10">
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="haat-card-shadow rounded-3xl border border-border bg-surface p-5 sm:p-7">
          <button
            type="button"
            onClick={openPicker}
            onDragEnter={(event) => {
              event.preventDefault();
              setDragActive(true);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = "copy";
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragActive(false);
              acceptFile(event.dataTransfer.files?.[0]);
            }}
            aria-label={c.browse}
            aria-busy={loading}
            className={`flex min-h-[280px] w-full flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
              dragActive
                ? "border-primary bg-surface-warm"
                : "border-border-strong/70 bg-surface-warm/50 hover:border-primary/60 hover:bg-surface-warm"
            }`}
          >
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
              <ImagePlus className="h-7 w-7" aria-hidden="true" />
            </span>
            <span className="font-display text-xl font-medium text-ink">
              {dragActive ? c.dropTitleActive : c.dropTitle}
            </span>
            <span className="max-w-sm text-sm text-ink-muted">{c.dropHint}</span>
            <span className="haat-press inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-fg">
              {c.browse}
            </span>
            <span className="text-[11px] font-medium text-ink-muted">
              {c.accepted}
            </span>
          </button>

          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            tabIndex={-1}
            onChange={(event) => {
              acceptFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />

          <p className="mt-4 inline-flex items-start gap-2 text-xs text-ink-muted">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-success"
              aria-hidden="true"
            />
            {c.privacy}
          </p>
        </section>

        <section className="haat-card-shadow flex flex-col rounded-3xl border border-border bg-surface p-5 sm:p-7">
          <div className="relative flex min-h-[280px] flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface-warm">
            {previewUrl ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt={c.previewAlt}
                  className="h-full max-h-[360px] w-full object-contain p-3"
                />
                {loading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-surface/80 p-6 text-center backdrop-blur-sm">
                    <Loader2
                      className="h-7 w-7 animate-spin text-primary"
                      aria-hidden="true"
                    />
                    <p className="max-w-xs text-sm font-medium text-ink">
                      {c.searching}
                    </p>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                <span className="inline-flex h-14 w-14 items-center justify-center rounded-full border border-border bg-surface text-ink-muted">
                  <Camera className="h-7 w-7" aria-hidden="true" />
                </span>
                <p className="max-w-xs text-sm text-ink-muted">
                  {c.previewEmpty}
                </p>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {selectedFile && !loading && (
              <button
                type="button"
                onClick={() => void runSearch(selectedFile)}
                className="haat-press inline-flex min-h-[44px] items-center justify-center rounded-full border border-border bg-surface px-4 text-xs font-semibold text-ink hover:bg-surface-warm"
              >
                {hasSearched ? c.searchAgain : c.retry}
              </button>
            )}
            {previewUrl && (
              <button
                type="button"
                onClick={openPicker}
                className="haat-press inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-fg hover:bg-primary-hover"
              >
                {c.change}
              </button>
            )}
          </div>
        </section>
      </div>

      {loading && (
        <p role="status" className="sr-only">
          {c.searching}
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="mt-6 flex flex-col gap-3 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="inline-flex items-start gap-2">
            <X className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          {selectedFile && !loading && (
            <button
              type="button"
              onClick={() => void runSearch(selectedFile)}
              className="haat-press inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-full border border-danger/40 bg-surface px-4 text-xs font-semibold text-danger"
            >
              {c.retry}
            </button>
          )}
        </div>
      )}

      {hasSearched && !loading && !error && (
        <section className="mt-12" aria-labelledby="visual-search-results">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
                {c.heuristicChip}
              </p>
              <h2
                id="visual-search-results"
                className="mt-2 font-display text-2xl font-medium text-ink sm:text-3xl"
              >
                {c.resultsTitle}
              </h2>
            </div>
            <span className="rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted">
              {c.resultsCount(matches.length)}
            </span>
          </div>

          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink-muted">
            {locale === "en" && note ? note : c.heuristicNote}
          </p>

          {matches.length === 0 ? (
            <div className="haat-card-shadow mt-6 rounded-2xl border border-border bg-surface p-6 text-center">
              <p className="font-display text-lg font-medium text-ink">
                {c.emptyTitle}
              </p>
              <p className="mt-1 text-sm text-ink-muted">{c.emptyBody}</p>
            </div>
          ) : (
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {matches.map((product) => {
                const title =
                  locale === "bn" ? product.titleBn : product.titleEn;
                const category =
                  locale === "bn"
                    ? product.categoryNameBn
                    : product.categoryNameEn;
                const maker =
                  locale === "bn" ? product.makerBn : product.makerEn;

                return (
                  <Link
                    key={product.id}
                    href={`/products/${product.slug}`}
                    className="haat-card-elevated group flex flex-col overflow-hidden rounded-2xl border border-border bg-surface"
                  >
                    <div className="relative aspect-[4/5] w-full overflow-hidden border-b border-border bg-surface-warm">
                      <Image
                        src={product.heroUrl}
                        alt={title}
                        fill
                        loading="lazy"
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="flex flex-1 flex-col p-4">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                        {category || c.categoryFallback}
                      </p>
                      <h3 className="mt-1 font-display text-lg font-medium leading-snug text-ink">
                        {title}
                      </h3>
                      {maker && (
                        <p className="mt-1 text-xs text-ink-muted">{maker}</p>
                      )}
                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
                        <span className="tabular-price text-sm font-semibold text-ink">
                          {formatPaisaToBdt(product.pricePaisa, locale)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                          {c.viewPiece}
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
