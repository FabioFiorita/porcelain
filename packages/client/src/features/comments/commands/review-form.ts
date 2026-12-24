import type {
  ReviewPreviewResponse,
  ReviewVerdict,
} from '@porcelain/contracts/comments';
import {
  keepReview,
  reviewFormEdited,
  reviewFormFrom,
  reviewRequest,
  reviewVerdictNote,
  withReviewBody,
  type KeptReview,
  type ReviewForm,
} from '../rules/comments.ts';

type ReviewPreview = Extract<ReviewPreviewResponse, { kind: 'available' }>;

type Change = (form: ReviewForm) => ReviewForm;

export function keptReviewForm(
  [kept, keep]: readonly [
    KeptReview,
    (change: (kept: KeptReview) => KeptReview) => void,
  ],
  preview: ReviewPreview,
): readonly [ReviewForm, (change: Change) => void] {
  return [
    reviewFormFrom(preview, kept),
    (change) =>
      keep((current) =>
        keepReview(preview, change(reviewFormFrom(preview, current))),
      ),
  ];
}

export function reviewFormBinding(
  [form, update]: readonly [ReviewForm, (change: Change) => void],
  preview: ReviewPreview,
  verdict: ReviewVerdict,
) {
  return {
    summary: form.summary,
    body: (id: string) => form.bodies[id] ?? '',
    setSummary: (summary: string) =>
      update((current) => ({ ...current, summary })),
    edit: (id: string) => (text: string) =>
      update((current) => withReviewBody(current, id, text)),
    request: reviewRequest(form, preview, verdict),
    note: reviewVerdictNote(form, preview, verdict),
    edited: reviewFormEdited(form, preview),
  };
}
