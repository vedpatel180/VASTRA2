import { Check, FileEdit, RotateCcw, X } from 'lucide-react';
import { useState } from 'react';
import { api } from '../lib/api';

interface AdminDescriptionDraftPanelProps {
  title: string;
  gender: 'women' | 'men' | 'unisex';
  category: string;
  collection: string;
  fabric: string;
  colorName?: string;
  approveLabel: string;
  onApprove: (draft: { description: string; fitNote: string; suggestedTags: string[] }) => Promise<void> | void;
  onCancel?: () => void;
}

export function AdminDescriptionDraftPanel({
  title,
  gender,
  category,
  collection,
  fabric,
  colorName,
  approveLabel,
  onApprove,
  onCancel,
}: AdminDescriptionDraftPanelProps) {
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');

  const [draftDesc, setDraftDesc] = useState('');
  const [draftFitNote, setDraftFitNote] = useState('');
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [hasDraft, setHasDraft] = useState(false);
  const [metaText, setMetaText] = useState('');

  const canGenerate = title.trim().length >= 3 && category.trim().length >= 2 && fabric.trim().length >= 3;

  const handleGenerate = async () => {
    if (!canGenerate || loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.adminGenerateDescription({
        name: title.trim(),
        gender,
        category: category.trim(),
        collection: collection.trim() || 'Seasonal Edition',
        fabric: fabric.trim(),
        colorName: colorName?.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      setDraftDesc(res.description);
      setDraftFitNote(res.fitNote);
      setDraftTags(res.suggestedTags);
      setHasDraft(true);
      const bits: string[] = ['Draft awaiting admin approval'];
      if (res.cached) bits.push('cached');
      if (typeof res.remainingQuota === 'number' && typeof res.dailyLimit === 'number') {
        bits.push(`${res.remainingQuota}/${res.dailyLimit} left today`);
      }
      setMetaText(bits.join(' · '));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate description draft.');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async () => {
    if (draftDesc.trim().length < 10) {
      setError('Editorial description must be at least 10 characters before approval.');
      return;
    }
    setPublishing(true);
    setError('');
    try {
      await onApprove({
        description: draftDesc.trim(),
        fitNote: draftFitNote.trim(),
        suggestedTags: draftTags,
      });
      setHasDraft(false);
      setNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save approved description.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-3 border border-[#C7A683]/45 bg-[#0C0C0B] p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#C7A683]">
          <FileEdit className="h-3.5 w-3.5" />
          <span>AI description draft (approval required)</span>
        </p>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close description draft panel"
            className="text-[#A49E95] hover:text-[#F5F2EC]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <input
        type="text"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Optional tailoring notes (e.g. horn buttons, unlined seams)"
        className="h-9 w-full border border-[#262421] bg-[#141413] px-2.5 text-xs text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none"
      />

      <button
        type="button"
        disabled={!canGenerate || loading}
        onClick={() => void handleGenerate()}
        className="h-9 w-full border border-[#C7A683] text-[11px] font-medium tracking-[0.05em] text-[#F5F2EC] transition-colors hover:bg-[#1C1B19] disabled:cursor-not-allowed disabled:opacity-45"
      >
        {loading ? 'Generating draft...' : hasDraft ? 'Regenerate draft' : 'Draft description with AI'}
      </button>

      {!canGenerate && (
        <p className="text-[11px] text-[#8C857A]">
          Enter product title, category, and fabric first to generate a grounded draft.
        </p>
      )}

      {error && (
        <div role="alert" className="space-y-1.5 border border-[#E07A7A]/50 bg-[#261818] p-2.5 text-[11px] text-[#F2B8B8]">
          <p>{error}</p>
          {canGenerate && (
            <button
              type="button"
              onClick={() => void handleGenerate()}
              className="inline-flex items-center gap-1 border border-[#F2B8B8]/40 px-2 py-0.5 text-[10px] text-[#F5F2EC]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {hasDraft && (
        <div className="space-y-2.5 border-t border-[#262421] pt-3">
          {metaText && <p className="text-[10px] text-[#C7A683]">{metaText}</p>}
          <label className="block text-[11px] text-[#A49E95]">
            Proposed editorial description (editable before approval)
            <textarea
              rows={4}
              value={draftDesc}
              onChange={(e) => setDraftDesc(e.target.value)}
              className="mt-1 w-full border border-[#262421] bg-[#141413] p-2.5 text-xs leading-relaxed text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
            />
          </label>
          <label className="block text-[11px] text-[#A49E95]">
            Proposed fit note
            <input
              type="text"
              value={draftFitNote}
              onChange={(e) => setDraftFitNote(e.target.value)}
              className="mt-1 h-9 w-full border border-[#262421] bg-[#141413] px-2.5 text-xs text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
            />
          </label>
          {draftTags.length > 0 && (
            <p className="text-[11px] text-[#8C857A]">Suggested tags: {draftTags.join(', ')}</p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={publishing}
              onClick={() => void handleApprove()}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 bg-[#F5F2EC] text-[11px] font-medium text-[#0C0C0B] hover:bg-[#DDD7CC] disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{publishing ? 'Saving...' : approveLabel}</span>
            </button>
            <button
              type="button"
              onClick={() => setHasDraft(false)}
              className="h-9 border border-[#262421] px-3 text-[11px] text-[#A49E95] hover:text-[#F5F2EC]"
            >
              Discard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
