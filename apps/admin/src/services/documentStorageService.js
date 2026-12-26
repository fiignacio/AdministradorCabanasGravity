import html2pdf from 'html2pdf.js';
import { getSafeErrorMessage } from '@cabanas/shared';
import { getSupabase } from '../store/useStore';

const PRIVATE_DOCUMENTS_BUCKET = 'quotes';
const DEFAULT_SIGNED_URL_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 días

/**
 * Generates a cryptographically strong identifier for private storage keys
 * so document URLs cannot be enumerated by timestamp or client name.
 *
 * @returns {string} Non-predictable UUID or random hex string.
 */
const generateSecureDocumentId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
};

/**
 * Triggers a local browser download for a generated PDF Blob and revokes
 * its object URL immediately afterwards to avoid memory leaks.
 *
 * @param {Blob} pdfBlob - Generated PDF file blob.
 * @param {string} downloadFileName - User-facing filename for local download.
 * @returns {void}
 */
export const downloadPdfBlob = (pdfBlob, downloadFileName) => {
  const blobUrl = URL.createObjectURL(pdfBlob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = downloadFileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(blobUrl);
};

/**
 * Renders an HTML element to a PDF Blob, downloads a local copy, uploads it
 * to the private Supabase Storage bucket under a non-predictable path, and
 * returns a time-limited Signed URL for safe sharing via WhatsApp.
 *
 * @param {object} params - Upload parameters.
 * @param {HTMLElement} params.element - DOM node to render as PDF.
 * @param {object} params.pdfOptions - html2pdf configuration object (must include filename).
 * @param {'quotes' | 'invitations'} params.folder - Logical folder inside the private bucket.
 * @param {object} [params.syncConfig] - Optional Supabase runtime config override.
 * @param {number} [params.expiresInSeconds] - Signed URL lifetime in seconds (default 7 days).
 * @returns {Promise<string>} Time-limited signed URL for the uploaded PDF.
 * @throws {Error} Throws a user-safe error if Supabase is unavailable or upload/signing fails.
 */
export const uploadPrivatePdfAndGetSignedUrl = async ({
  element,
  pdfOptions,
  folder,
  syncConfig,
  expiresInSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS
}) => {
  if (!element) {
    throw new Error('No se pudo generar la vista previa del documento.');
  }

  const pdfBlob = await html2pdf().set(pdfOptions).from(element).output('blob');
  downloadPdfBlob(pdfBlob, pdfOptions.filename);

  const supabaseClient = getSupabase(syncConfig);
  if (!supabaseClient) {
    throw new Error('El servicio de almacenamiento en la nube no está configurado.');
  }

  const monthPartition = new Date().toISOString().slice(0, 7);
  const storagePath = `${folder}/${monthPartition}/${generateSecureDocumentId()}.pdf`;

  const { error: uploadError } = await supabaseClient.storage
    .from(PRIVATE_DOCUMENTS_BUCKET)
    .upload(storagePath, pdfBlob, {
      contentType: 'application/pdf',
      cacheControl: '3600',
      upsert: false
    });

  if (uploadError) {
    throw new Error(
      getSafeErrorMessage(uploadError, 'No se pudo subir el PDF al almacenamiento privado.')
    );
  }

  const { data: signedData, error: signError } = await supabaseClient.storage
    .from(PRIVATE_DOCUMENTS_BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds);

  if (signError || !signedData?.signedUrl) {
    throw new Error(
      getSafeErrorMessage(signError, 'No se pudo generar el enlace temporal del documento.')
    );
  }

  return signedData.signedUrl;
};
