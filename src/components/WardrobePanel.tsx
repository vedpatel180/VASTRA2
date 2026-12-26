import type { User } from 'firebase/auth';
import { Check, Cloud, LogOut, Pencil, RotateCcw, Shirt, Tag, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AiServiceError,
  deleteWardrobeItem,
  tagWardrobePhoto,
  updateWardrobeItemTags,
} from '../lib/aiClient';
import { normalizeWardrobeCorrection, type WardrobeEntry } from '../lib/aiGrounding';
import { prepareAiPhotoFile, type PreparedAiPhoto } from '../lib/aiImage';
import {
  listWardrobeItemsFromFirestore,
  saveWardrobeItemInFirestore,
  signInWithGoogleForFirestoreSync,
  signOutFirestoreSync,
  subscribeAiFirestoreAuth,
} from '../lib/firebaseAiDb';

interface WardrobePanelProps {
  userId?: string | null;
}

const SEASONS = ['All-season', 'Spring', 'Summer', 'Autumn', 'Winter'];
const PATTERNS = ['Solid', 'Striped', 'Checked', 'Textured', 'Floral', 'Minimal Print'];

export function WardrobePanel({ userId }: WardrobePanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudReady, setCloudReady] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);

  const [consent, setConsent] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<PreparedAiPhoto | null>(null);
  const [tagging, setTagging] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [quotaInfo, setQuotaInfo] = useState<{ remaining: number; limit: number } | null>(null);

  const [items, setItems] = useState<WardrobeEntry[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editType, setEditType] = useState('');
  const [editColorName, setEditColorName] = useState('');
  const [editColorHex, setEditColorHex] = useState('#2C2B29');
  const [editPattern, setEditPattern] = useState('Solid');
  const [editSeason, setEditSeason] = useState('All-season');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    return subscribeAiFirestoreAuth(({ ready, user }) => {
      setCloudReady(ready);
      setCloudUser(user);
    });
  }, []);

  const cloudUid = cloudUser?.uid ?? null;
  useEffect(() => {
    if (!cloudReady || !cloudUid) return;
    let active = true;
    void listWardrobeItemsFromFirestore(cloudUid)
      .then((saved) => {
        if (!active || saved.length === 0) return;
        setItems((prev) => {
          const existingIds = new Set(prev.map((i) => i.id));
          const merged = [...prev];
          for (const item of saved) {
            if (!existingIds.has(item.id)) merged.push(item);
          }
          return merged;
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load synced wardrobe items.');
      });
    return () => {
      active = false;
    };
  }, [cloudReady, cloudUid]);

  const handleConnectGoogleSync = async () => {
    setCloudBusy(true);
    setError('');
    try {
      await signInWithGoogleForFirestoreSync();
      setNotice('Connected Firebase sync. New tags and corrections will be saved to your account.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect Google sync right now.');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleDisconnectGoogleSync = async () => {
    setCloudBusy(true);
    setError('');
    try {
      await signOutFirestoreSync();
      setNotice('Disconnected Firebase sync. Guest session mode is active.');
    } catch {
      setError('Unable to disconnect sync right now.');
    } finally {
      setCloudBusy(false);
    }
  };

  const clearPending = () => {
    setPendingPhoto(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSelectFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setNotice('');
    try {
      const prepared = await prepareAiPhotoFile(file, 1024);
      setPendingPhoto(prepared);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read this photo.');
    }
  };

  const handleAutoTag = async () => {
    if (!pendingPhoto || tagging) return;
    if (!consent) {
      setError('Please grant consent before processing this wardrobe photo.');
      return;
    }

    setTagging(true);
    setError('');
    setNotice('');
    try {
      const res = await tagWardrobePhoto({
        imageBase64: pendingPhoto.base64,
        mimeType: pendingPhoto.mimeType,
        consentGranted: true,
        userId: cloudUid ?? userId ?? null,
      });

      const entry: WardrobeEntry = {
        id: res.itemId,
        previewUrl: pendingPhoto.previewUrl,
        fileName: pendingPhoto.fileName,
        detectedType: res.tags.clothingType,
        detectedColorName: res.tags.colorName,
        clothingType: res.tags.clothingType,
        colorName: res.tags.colorName,
        colorHex: res.tags.colorHex,
        pattern: res.tags.pattern,
        season: res.tags.season,
        materialHint: res.tags.materialHint,
        styleNotes: res.tags.styleNotes,
        userCorrected: res.userCorrected,
        cached: res.cached,
        createdAt: new Date().toISOString(),
      };

      if (cloudUser?.emailVerified) {
        await saveWardrobeItemInFirestore(entry).catch((err) => {
          setError(err instanceof Error ? err.message : 'Tagged locally, but cloud sync failed.');
        });
      }

      setItems((prev) => [entry, ...prev]);
      setQuotaInfo({ remaining: res.remainingQuota, limit: res.dailyLimit });
      setNotice(
        cloudUser?.emailVerified
          ? `Tagged "${entry.clothingType}" in ${entry.colorName} and saved tags to Firebase.`
          : `Tagged "${entry.clothingType}" in ${entry.colorName}. You can edit or delete it below.`,
      );
      clearPending();
    } catch (err) {
      setError(
        err instanceof AiServiceError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to auto-tag photo right now.',
      );
    } finally {
      setTagging(false);
    }
  };

  const startEdit = (entry: WardrobeEntry) => {
    setEditingId(entry.id);
    setEditType(entry.clothingType);
    setEditColorName(entry.colorName);
    setEditColorHex(entry.colorHex);
    setEditPattern(entry.pattern || 'Solid');
    setEditSeason(entry.season || 'All-season');
    setEditNotes(entry.styleNotes || '');
    setError('');
  };

  const handleSaveEdit = async (entryId: string) => {
    const check = normalizeWardrobeCorrection({
      clothingType: editType,
      colorName: editColorName,
      colorHex: editColorHex,
      pattern: editPattern,
      season: editSeason,
      styleNotes: editNotes,
    });
    if (!check.ok) {
      setError(check.error);
      return;
    }

    setSavingEdit(true);
    setError('');
    try {
      if (cloudUser?.emailVerified) {
        await updateWardrobeItemTags({
          itemId: entryId,
          tags: check.value,
          userId: cloudUid,
        });
      }

      setItems((prev) =>
        prev.map((item) =>
          item.id === entryId
            ? {
                ...item,
                ...check.value,
                userCorrected: true,
              }
            : item,
        ),
      );
      setEditingId(null);
      setNotice('Saved your tag corrections.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save tag corrections.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    setError('');
    if (cloudUser?.emailVerified) {
      await deleteWardrobeItem({ itemId: entryId, userId: cloudUid }).catch(() => undefined);
    }
    setItems((prev) => prev.filter((item) => item.id !== entryId));
    if (editingId === entryId) setEditingId(null);
    setNotice('Photo and wardrobe tags deleted.');
  };

  const handleDeleteAll = async () => {
    setError('');
    const current = [...items];
    setItems([]);
    setEditingId(null);
    if (cloudUser?.emailVerified) {
      await Promise.all(
        current.map((entry) =>
          deleteWardrobeItem({ itemId: entry.id, userId: cloudUid }).catch(() => undefined),
        ),
      );
    }
    clearPending();
    setNotice('All wardrobe photos and tags have been removed.');
  };

  const inputClass =
    'h-9 w-full border border-[#262421] bg-[#0C0C0B] px-2.5 text-xs text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none';

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-4 border border-[#262421] bg-[#141413] p-6 lg:col-span-5">
          <div>
            <h2 className="font-display text-2xl font-normal text-[#F5F2EC]">Wardrobe auto-tagging</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#A49E95]">
              Upload a photo of a piece you own to detect clothing type and color. Review and correct any tag, or delete the photo anytime.
            </p>
          </div>

          <label className="flex cursor-pointer items-start gap-3 border border-[#262421] bg-[#0C0C0B] p-3.5 text-xs leading-relaxed text-[#E6E2D9]">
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
              I consent to analyzing my uploaded garment photo to detect clothing type and color. I can edit tags or delete this photo at any time.
            </span>
          </label>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handleSelectFile(e)}
            className="sr-only"
            aria-label="Upload wardrobe garment photo"
          />

          {!pendingPhoto ? (
            <button
              type="button"
              disabled={!consent}
              onClick={() => fileInputRef.current?.click()}
              className="flex h-40 w-full flex-col items-center justify-center gap-2 border border-dashed border-[#262421] bg-[#0C0C0B] px-4 text-center text-xs text-[#A49E95] transition-colors hover:border-[#C7A683] hover:text-[#F5F2EC] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Upload className="h-5 w-5 text-[#C7A683]" strokeWidth={1.5} />
              <span>{consent ? 'Choose garment photo (JPEG, PNG, WebP · max 4 MB)' : 'Grant consent above to upload'}</span>
            </button>
          ) : (
            <div className="space-y-3 border border-[#262421] bg-[#0C0C0B] p-3">
              <div className="relative aspect-[16/10] max-h-36 w-full overflow-hidden">
                <img
                  src={pendingPhoto.previewUrl}
                  alt="Preview of garment photo pending auto-tagging"
                  className="h-full w-full object-contain"
                />
                <button
                  type="button"
                  onClick={clearPending}
                  aria-label="Remove pending photo"
                  className="absolute top-2 right-2 inline-flex items-center gap-1 border border-[#262421] bg-[#0C0C0B]/92 px-2 py-1 text-[11px] text-[#F5F2EC] hover:border-[#E07A7A] hover:text-[#E07A7A]"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Delete</span>
                </button>
              </div>
              <p className="truncate text-[11px] text-[#A49E95]">{pendingPhoto.fileName}</p>
            </div>
          )}

          <button
            type="button"
            disabled={!pendingPhoto || !consent || tagging}
            onClick={() => void handleAutoTag()}
            className="inline-flex h-11 w-full items-center justify-center gap-2 bg-[#F5F2EC] text-xs font-medium tracking-[0.06em] text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Tag className="h-4 w-4" strokeWidth={1.6} />
            <span>{tagging ? 'Detecting type & color...' : 'Detect type & color'}</span>
          </button>

          {quotaInfo && (
            <p className="text-[11px] text-[#8C857A] tabular-nums">
              Daily tagging allowance: {quotaInfo.remaining} / {quotaInfo.limit} remaining
            </p>
          )}

          <div className="border-t border-[#262421] pt-3">
            {cloudUser ? (
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#A49E95]">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Cloud className="h-3.5 w-3.5 shrink-0 text-[#C7A683]" />
                  <span className="truncate">Synced via Firebase ({cloudUser.email})</span>
                </span>
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => void handleDisconnectGoogleSync()}
                  className="inline-flex shrink-0 items-center gap-1 text-[#A49E95] underline underline-offset-4 hover:text-[#F5F2EC]"
                >
                  <LogOut className="h-3 w-3" />
                  <span>Disconnect</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8C857A]">
                <span>Guest session active. Sync tags to Firebase Firestore across devices:</span>
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => void handleConnectGoogleSync()}
                  className="inline-flex items-center gap-1.5 border border-[#262421] px-2.5 py-1 text-[11px] text-[#F5F2EC] hover:border-[#C7A683]"
                >
                  <Cloud className="h-3 w-3 text-[#C7A683]" />
                  <span>{cloudBusy ? 'Connecting...' : 'Sync with Google'}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-7">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#F5F2EC]">
              Tagged wardrobe ({items.length})
            </h3>
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => void handleDeleteAll()}
                className="text-xs text-[#E07A7A] underline underline-offset-4 hover:text-[#F2B8B8]"
              >
                Delete all photos
              </button>
            )}
          </div>

          {error && (
            <div role="alert" className="space-y-2 border border-[#E07A7A]/50 bg-[#261818] p-3.5 text-xs text-[#F2B8B8]">
              <p>{error}</p>
              {pendingPhoto && consent && (
                <button
                  type="button"
                  onClick={() => void handleAutoTag()}
                  className="inline-flex items-center gap-1.5 border border-[#F2B8B8]/40 px-2.5 py-1 text-[11px] text-[#F5F2EC]"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}

          {notice && (
            <p role="status" className="border border-[#C7A683]/40 bg-[#1C1B19] px-3.5 py-2.5 text-xs text-[#C7A683]">
              {notice}
            </p>
          )}

          {items.length === 0 ? (
            <div className="border border-[#262421] bg-[#141413]/60 p-10 text-center text-xs text-[#8C857A]">
              No wardrobe photos tagged yet. Upload a garment photo to detect its clothing type and color.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {items.map((entry) => {
                const isEditing = editingId === entry.id;
                return (
                  <article key={entry.id} className="border border-[#262421] bg-[#141413] p-4">
                    <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-[#0C0C0B]">
                      {entry.previewUrl ? (
                        <img
                          src={entry.previewUrl}
                          alt={`${entry.colorName} ${entry.clothingType}`}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-[#8C857A]">
                          <Shirt className="h-8 w-8 text-[#C7A683]/70" strokeWidth={1.3} />
                          <span className="text-[11px]">Synced metadata only (photo stays on device)</span>
                        </div>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="mt-4 space-y-2.5">
                        <div>
                          <label className="block text-[11px] text-[#A49E95]">Clothing type</label>
                          <input
                            type="text"
                            value={editType}
                            onChange={(e) => setEditType(e.target.value)}
                            aria-label="Correct clothing type"
                            className={`mt-1 ${inputClass}`}
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <div className="col-span-2">
                            <label className="block text-[11px] text-[#A49E95]">Color name</label>
                            <input
                              type="text"
                              value={editColorName}
                              onChange={(e) => setEditColorName(e.target.value)}
                              aria-label="Correct color name"
                              className={`mt-1 ${inputClass}`}
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#A49E95]">Swatch</label>
                            <input
                              type="color"
                              value={editColorHex}
                              onChange={(e) => setEditColorHex(e.target.value)}
                              aria-label="Correct color swatch"
                              className="mt-1 h-9 w-full cursor-pointer border border-[#262421] bg-[#0C0C0B] p-1"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="block text-[11px] text-[#A49E95]">
                            Pattern
                            <select
                              value={editPattern}
                              onChange={(e) => setEditPattern(e.target.value)}
                              className={`mt-1 ${inputClass}`}
                            >
                              {PATTERNS.map((p) => (
                                <option key={p} value={p}>{p}</option>
                              ))}
                            </select>
                          </label>
                          <label className="block text-[11px] text-[#A49E95]">
                            Season
                            <select
                              value={editSeason}
                              onChange={(e) => setEditSeason(e.target.value)}
                              className={`mt-1 ${inputClass}`}
                            >
                              {SEASONS.map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                          </label>
                        </div>
                        <label className="block text-[11px] text-[#A49E95]">
                          Notes
                          <input
                            type="text"
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            className={`mt-1 ${inputClass}`}
                          />
                        </label>
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => void handleSaveEdit(entry.id)}
                            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 bg-[#F5F2EC] text-[11px] font-medium text-[#0C0C0B]"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Save tags</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            aria-label="Cancel editing tags"
                            className="inline-flex h-9 w-9 items-center justify-center border border-[#262421] text-[#A49E95] hover:text-[#F5F2EC]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-medium text-[#F5F2EC]">{entry.clothingType}</h4>
                          <span className="text-[10px] uppercase tracking-[0.06em] text-[#C7A683]">
                            {entry.userCorrected ? 'Corrected' : entry.cached ? 'Cached' : 'Detected'}
                          </span>
                        </div>
                        <p className="flex items-center gap-2 text-xs text-[#A49E95]">
                          <span
                            className="inline-block h-3 w-3 border border-white/25"
                            style={{ backgroundColor: entry.colorHex }}
                            aria-hidden="true"
                          />
                          <span>
                            {entry.colorName} · {entry.pattern} · {entry.season}
                          </span>
                        </p>
                        {entry.materialHint && (
                          <p className="text-[11px] text-[#8C857A]">{entry.materialHint}</p>
                        )}
                        {entry.styleNotes && (
                          <p className="text-[11px] leading-relaxed text-[#A49E95]">{entry.styleNotes}</p>
                        )}
                        <div className="flex gap-2 border-t border-[#262421] pt-3">
                          <button
                            type="button"
                            onClick={() => startEdit(entry)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 border border-[#262421] py-1.5 text-[11px] text-[#F5F2EC] hover:border-[#C7A683]"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Edit tags</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteEntry(entry.id)}
                            aria-label={`Delete photo ${entry.clothingType}`}
                            className="inline-flex items-center justify-center gap-1.5 border border-[#262421] px-3 py-1.5 text-[11px] text-[#E07A7A] hover:border-[#E07A7A]"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
