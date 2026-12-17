'use strict';

const { ValidationError } = require('@strapi/utils').errors;

const trim = (value) => value.replace(/\/+(?=\?|$)/, '') || '/';
const key = (value) => trim(value).toLowerCase();

function validate(event) {
  const { data } = event.params;
  if ('source' in data) {
    const source = typeof data.source === 'string' ? data.source.trim() : '';
    if (!/^\/(?!\/)[^\s\\#]+$/.test(source)) throw new ValidationError('Source URL must be a path that starts with /, for example /ppdb');
    if (/^\/healthz\/?(?:\?|$)/i.test(source)) throw new ValidationError('/healthz is reserved for the server health check');
    data.source = trim(source);
  }
  if ('target' in data) {
    const target = typeof data.target === 'string' ? data.target.trim() : '';
    let valid = /^\/(?!\/)[^\s\\]*$/.test(target);
    if (/^https?:\/\/[^\s]+$/i.test(target)) {
      try { valid = Boolean(new URL(target).hostname); } catch { valid = false; }
    }
    if (!valid) throw new ValidationError('Target URL must start with https://, http:// or /');
    data.target = target;
  }
  if ('source' in data && 'target' in data && data.target.startsWith('/') && key(data.target) === key(data.source)) {
    throw new ValidationError('Source and target are the same address, which would loop');
  }
  if ('code' in data && ![301, 302, 307, 308].includes(Number(data.code))) throw new ValidationError('HTTP code must be 301, 302, 307 or 308');
}

module.exports = { beforeCreate: validate, beforeUpdate: validate };
