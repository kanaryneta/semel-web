/**
 * Links for calling a teacher or writing to her on WhatsApp.
 * Only for a full mobile number: people added before full numbers were kept have just the last 4 digits, and get no links.
 */
const mobile = (phone?: string) => { const d = (phone ?? '').replace(/\D/g, ''); return /^05\d{8}$/.test(d) ? d : null; };

/** "0501234567" → "050-1234567", or null when it isn't a full mobile number. */
export const showPhone = (phone?: string) => { const d = mobile(phone); return d && `${d.slice(0, 3)}-${d.slice(3)}`; };
export const telLink = (phone?: string) => { const d = mobile(phone); return d && `tel:${d}`; };
/** WhatsApp takes the number with the country code, and may open with a message ready to send. */
export const whatsappLink = (phone?: string, message = '') => {
  const d = mobile(phone);
  return d && `https://wa.me/972${d.slice(1)}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
};
