import { Camera, RotateCcw, Trash2, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { AiServiceError, runVisualSearch } from '../lib/aiClient';
import {
  groundVisualSearchMatches,
  type GroundedVisualMatch,
  type VisualSearchDetected,
} from '../lib/aiGrounding';
import { prepareAiPhotoFile, type PreparedAiPhoto } from '../lib/aiImage';
import { useLocale } from '../lib/locale-context';
import type { Product } from '../types';
import { ProductImage } from './ProductImage';

interface VisualSearchPanelProps {
  products: Product[];
  userId?: string | null;
  onSelectProduct: (product: Product) => void;
  onClose: () => void;
}

export function VisualSearchPanel({
  products,
  userId,
  onSelectProduct,
  onClose,
}: VisualSearchPanelProps) {
  const { money } = useLocale();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [consent, setConsent] = useState(false);
  const [photo, setPhoto] = useState<PreparedAiPhoto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [detected, setDetected] = useState<VisualSearchDetected | null>(null);
  const [matches, setMatches] = useState<GroundedVisualMatch[]>([]);
  const [quotaInfo, setQuotaInfo] = useState<{ remaining: number; limit: number } | null>(null);
  const [cached, setCached] = useState(false);

  const clearPhoto = () => {
    setPhoto(null);
    setDetected(null);
    setMatches([]);
    setError('');
    setCached(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setDetected(null);
    setMatches([]);
    setCached(false);
    try {
      const prepared = await prepareAiPhotoFile(file, 1024);
      setPhoto(prepared);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read this photo.');
    }
  };

  const handleAnalyze = async () => {
    if (!photo || loading) return;
    if (!consent) {
      setError('Please confirm consent before processing your photo.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await runVisualSearch({
        imageBase64: photo.base64,
        mimeType: photo.mimeType,
        consentGranted: true,
        userId: userId ?? null,
      });

      setDetected(res.detected);
      const grounded = groundVisualSearchMatches(
        res.matches.map((m) => ({
          productId: m.productId,
          similarityNote: m.similarityNote,
          matchScore: m.matchScore,
        })),
        products,
        4,
      );
      setMatches(grounded);
      setQuotaInfo({ remaining: res.remainingQuota, limit: res.dailyLimit });
      setCached(Boolean(res.cached));
    } catch (err) {
      setError(
        err instanceof AiServiceError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to complete visual search right now.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <p className="text-xs leading-relaxed text-[#A49E95]">
            Upload a garment or accessory photo to discover visually similar in-stock pieces from the VASTRA catalog. Photos are resized on your device and you can delete them anytime.
          </p>

          <label className="flex cursor-pointer items-start gap-3 border border-[#262421] bg-[#141413] p-3.5 text-xs leading-relaxed text-[#E6E2D9]">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => {
                setConsent(e.target.checked);
                if (e.target.checked) setError('');
              }}
              className="mt-0.5 accent-[#C7A683]"
            />
            <span>
              I consent to analyzing this photo to find similar VASTRA pieces. I understand I can delete the photo immediately at any time.
            </span>
          </label>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handleFileChange(e)}
            className="sr-only"
            aria-label="Upload photo for visual search"
          />

          {!photo ? (
            <button
              type="button"
              disabled={!consent}
              onClick={() => fileInputRef.current?.click()}
              className="flex h-44 w-full flex-col items-center justify-center gap-2 border border-dashed border-[#262421] bg-[#141413] px-4 text-center text-xs text-[#A49E95] transition-colors hover:border-[#C7A683] hover:text-[#F5F2EC] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Upload className="h-5 w-5 text-[#C7A683]" strokeWidth={1.5} />
              <span>{consent ? 'Choose a JPEG, PNG, or WebP photo (max 4 MB)' : 'Grant consent above to upload a photo'}</span>
            </button>
          ) : (
            <div className="space-y-3 border border-[#262421] bg-[#141413] p-3">
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0C0C0B]">
                <img
                  src={photo.previewUrl}
                  alt="Uploaded photo preview for visual search"
                  className="h-full w-full object-contain"
                />
                <button
                  type="button"
                  onClick={clearPhoto}
                  aria-label="Delete uploaded search photo"
                  className="absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 border border-[#262421] bg-[#0C0C0B]/92 px-2.5 py-1.5 text-[11px] text-[#F5F2EC] hover:border-[#E07A7A] hover:text-[#E07A7A]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete photo</span>
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#A49E95]">
                <span className="truncate">{photo.fileName}</span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="shrink-0 underline underline-offset-4 hover:text-[#F5F2EC]"
                >
                  Replace
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={!photo || !consent || loading}
              onClick={() => void handleAnalyze()}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 bg-[#F5F2EC] px-5 text-xs font-medium tracking-[0.06em] text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Camera className="h-4 w-4" strokeWidth={1.6} />
              <span>{loading ? 'Finding similar pieces...' : 'Find similar pieces'}</span>
            </button>
            {photo && (
              <button
                type="button"
                onClick={clearPhoto}
                className="h-11 border border-[#262421] px-4 text-xs text-[#A49E95] hover:border-[#E07A7A] hover:text-[#E07A7A]"
              >
                Clear
              </button>
            )}
          </div>

          {quotaInfo && (
            <p className="text-[11px] text-[#8C857A] tabular-nums">
              Daily visual search allowance: {quotaInfo.remaining} / {quotaInfo.limit} remaining
              {cached ? ' · Served from cache' : ''}
            </p>
          )}
        </div>

        <div className="space-y-4 lg:col-span-7">
          {error && (
            <div role="alert" className="space-y-2 border border-[#E07A7A]/50 bg-[#261818] p-4 text-xs text-[#F2B8B8]">
              <p>{error}</p>
              {photo && consent && (
                <button
                  type="button"
                  onClick={() => void handleAnalyze()}
                  className="inline-flex items-center gap-1.5 border border-[#F2B8B8]/40 px-2.5 py-1 text-[11px] text-[#F5F2EC] hover:border-[#F5F2EC]"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}

          {loading && (
            <div role="status" className="border border-[#262421] bg-[#141413] p-6 text-xs text-[#A49E95]">
              Analyzing garment silhouette and matching against live in-stock VASTRA inventory...
            </div>
          )}

          {!loading && detected && (
            <div className="border border-[#262421] bg-[#141413] p-4">
              <p className="text-[11px] uppercase tracking-[0.08em] text-[#8C857A]">Detected in photo</p>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#F5F2EC]">
                <span className="font-medium">{detected.clothingType}</span>
                <span className="inline-flex items-center gap-1.5 text-[#A49E95]">
                  <span
                    className="inline-block h-3 w-3 border border-white/25"
                    style={{ backgroundColor: detected.colorHex }}
                    aria-hidden="true"
                  />
                  <span>{detected.colorName}</span>
                </span>
              </div>
              {detected.styleNotes && (
                <p className="mt-1.5 text-xs leading-relaxed text-[#A49E95]">{detected.styleNotes}</p>
              )}
            </div>
          )}

          {!loading && detected && matches.length === 0 && (
            <p className="border border-[#262421] bg-[#141413] p-6 text-xs text-[#A49E95]">
              No current in-stock VASTRA pieces closely matched this photo. Try a different angle or search by text.
            </p>
          )}

          {!loading && matches.length > 0 && (
            <div className="space-y-3">
              <p className="text-[11px] uppercase tracking-[0.08em] text-[#C7A683]">
                Similar in-stock pieces ({matches.length})
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {matches.map((match) => {
                  const fullProduct = products.find((p) => p.id === match.productId);
                  return (
                    <button
                      key={match.productId}
                      type="button"
                      onClick={() => {
                        if (fullProduct) {
                          onSelectProduct(fullProduct);
                          onClose();
                        }
                      }}
                      className="flex gap-3 border border-[#262421] bg-[#141413] p-3 text-left transition-colors hover:border-[#C7A683]"
                    >
                      <div className="h-24 w-18 shrink-0 overflow-hidden bg-[#0C0C0B]">
                        <ProductImage
                          src={match.image}
                          alt={match.name}
                          objectPosition={match.objectPosition}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="line-clamp-2 text-xs font-medium leading-snug text-[#F5F2EC]">{match.name}</p>
                          <span className="shrink-0 text-[11px] tabular-nums text-[#C7A683]">
                            {match.matchScore}%
                          </span>
                        </div>
                        <p className="mt-1 text-xs tabular-nums text-[#F5F2EC]">{money(match.priceCents)}</p>
                        <p className="mt-1 text-[11px] text-[#A49E95]">
                          {match.colorName} · {match.stock} in stock
                        </p>
                        <p className="mt-1 line-clamp-2 text-[11px] text-[#8C857A]">{match.similarityNote}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!loading && !detected && !error && (
            <div className="border border-[#262421] bg-[#141413]/50 p-8 text-center text-xs text-[#8C857A]">
              Matches appear here strictly from active, in-stock catalog pieces.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
