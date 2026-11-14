import fs from 'node:fs';
import path from 'node:path';

export interface GalleryPhoto { thumb: string; large: string; }
// private albums are served only after login: the public pages must never receive their photos (use publicAlbum)
export interface GalleryAlbum { added: number; season: string; slug: string; title: string; photos: GalleryPhoto[]; count: number; private: boolean; }

interface ManifestAlbum { season: string; slug: string; title: string; added?: number; photos: string[]; }

function readManifest(dir: string, isPrivate: boolean): GalleryAlbum[] {
    const file = path.join(process.cwd(), 'public', dir, 'manifest.json');
    if (!fs.existsSync(file)) return [];
    const manifest = JSON.parse(fs.readFileSync(file, 'utf8')) as ManifestAlbum[];
    return manifest.map((a) => ({
        season: a.season,
        slug: a.slug,
        title: a.title,
        added: a.added ?? 0,
        private: isPrivate,
        count: a.photos.length,
        photos: a.photos.map((base) => ({
            thumb: `/${dir}/${a.season}/${a.slug}/${base}-t.jpg`,
            large: `/${dir}/${a.season}/${a.slug}/${base}-l.jpg`,
        })),
    }));
}

// Albums come from public/galleria/manifest.json (public) and public/galleria-privata/manifest.json (private),
// written by scripts/make-gallery.mjs before each build.
export function getGalleryAlbums(): GalleryAlbum[] {
    const albums = [...readManifest('galleria', false), ...readManifest('galleria-privata', true)];
    // newest season first, then most recently uploaded album first
    return albums.sort((a, b) => b.season.localeCompare(a.season) || b.added - a.added || a.title.localeCompare(b.title));
}

export function getGalleryAlbum(season: string, slug: string): GalleryAlbum | null {
    return getGalleryAlbums().find((a) => a.season === season && a.slug === slug) || null;
}

// What the public gallery list may show: private albums keep title and photo count, never the photos
export const publicAlbum = (a: GalleryAlbum): GalleryAlbum => (a.private ? { ...a, photos: [] } : a);
