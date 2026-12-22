export const number = new Intl.NumberFormat('en-US');

const pageNames = {
  '/': 'Home', '/about-us/': 'About Us', '/daftar/': 'Admission', '/elementary/': 'Elementary',
  '/junior-high-school/': 'Junior High School', '/senior-high-school/': 'Senior High School',
  '/programs/character-building/': 'Character Building', '/programs/career_planning/': 'Career Planning',
  '/digital-classroom-2/': 'Digital Classroom', '/prestasi/': 'Achievements', '/parents-club/': 'Parents Club', '/careers/': 'Careers',
};

export function pageName(path) {
  if (pageNames[path]) return pageNames[path];
  const last = path.split('/').filter(Boolean).pop() || 'Home';
  let words = last;
  try {
    words = decodeURIComponent(last);
  } catch {
    // Keep the address as it is.
  }
  words = words.replace(/[-_]+/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export const sourceName = (name) => (name === 'Direct' ? 'Typed the address or a saved link' : name);

export function duration(seconds) {
  if (seconds === null || seconds === undefined) return '–';
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}
