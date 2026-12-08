/**
 * Input sanitization and validation helpers shared across Vibely controllers.
 */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Strips HTML tags and control characters from plain-text user input.
 */
function sanitizePlainText(value, maxLength = 500) {
  if (typeof value !== 'string') {
    return '';
  }

  return value
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Removes executable scripts, event-handler attributes, and unsafe URLs from
 * rich-text HTML descriptions while keeping basic formatting tags.
 */
function sanitizeRichText(value, maxLength = 5000) {
  if (typeof value !== 'string') {
    return '';
  }

  return value
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Validates and normalizes an email address.
 */
function normalizeEmail(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().toLowerCase().slice(0, 150);
}

function isValidEmail(email) {
  return typeof email === 'string' && email.length <= 150 && EMAIL_REGEX.test(email);
}

/**
 * Escapes SQL LIKE wildcard characters so user search queries act literally.
 */
function escapeLikeWildcards(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

module.exports = {
  sanitizePlainText,
  sanitizeRichText,
  normalizeEmail,
  isValidEmail,
  escapeLikeWildcards
};
