import { Calendar, File, Folder, Layout, Question } from '@strapi/icons';
import { useAuth } from '@strapi/strapi/admin';

export const slug = (name) => `api::${name}.${name}`;
export const collection = (name) => `/content-manager/collection-types/${slug(name)}`;
export const admissions = `/content-manager/single-types/${slug('admission')}`;
export const mediaLibrary = '/plugins/upload';
export const editorPermission = (operation) => `plugin::content-manager.explorer.${operation}`;

const editableSections = [
  { name: 'article', label: 'Articles', href: collection('article'), Icon: File, detail: 'News and school stories' },
  { name: 'admission', label: 'Admissions', href: admissions, Icon: Calendar, detail: 'Registration and contact details' },
  { name: 'admission-faq', label: 'Admission FAQs', href: collection('admission-faq'), Icon: Question, detail: 'Questions and answers for families' },
  { name: 'homepage-highlight', label: 'Homepage highlights', href: collection('homepage-highlight'), Icon: Layout, detail: 'Bilingual homepage carousel' },
  { label: 'Media Library', href: mediaLibrary, Icon: Folder, detail: 'Images, videos, and files' },
  { name: 'site-media', label: 'Site media', href: collection('site-media'), Icon: Folder, detail: 'Replace media already used on the site' },
];

export const schoolCollections = Object.fromEntries(editableSections.filter(({ name }) => name)
  .map(({ name, label }) => [slug(name), label]));

export function useSchoolNavigation() {
  const permissions = useAuth('SchoolNavigation', (state) => state.permissions);
  const can = (action, subject) => Boolean(permissions?.some((entry) => entry.action === action && (!subject || entry.subject === subject)));
  const read = (name) => can(editorPermission('read'), slug(name));
  const media = can('plugin::upload.read');
  return {
    access: { articles: read('article'), faqs: read('admission-faq'), media },
    manageAdmissions: read('admission'),
    addArticle: can(editorPermission('create'), slug('article')),
    items: editableSections.filter(({ name }) => name ? read(name) : media),
  };
}
