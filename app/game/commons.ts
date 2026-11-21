import { createHash } from 'node:crypto'

/**
 * The URL of a Wikimedia Commons file's thumbnail on its upload host. The
 * path holds the MD5 hash of the file's name. `Special:FilePath` would
 * redirect through hosts the content security policy blocks
 */
export const writeThumbnailUrl = (file: string): string => {
  const name = file.replaceAll(` `, `_`)
  const hash = createHash(`md5`).update(name).digest(`hex`)
  const encoded = encodeURIComponent(name)
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${hash[0]}/${hash.slice(0, 2)}/${encoded}/${writeThumbnailName(encoded)}`
}

/**
 * Commons renders an SVG as a PNG, and a TIFF or PDF's first page as a JPEG,
 * and names the thumbnail for that
 */
const writeThumbnailName = (encoded: string): string => {
  const extension = encoded.slice(encoded.lastIndexOf(`.`) + 1).toLowerCase()
  if (extension === `svg`) {
    return `${THUMBNAIL_WIDTH}px-${encoded}.png`
  }
  if (extension === `tif` || extension === `tiff`) {
    return `lossy-page1-${THUMBNAIL_WIDTH}px-${encoded}.jpg`
  }
  return extension === `pdf`
    ? `page1-${THUMBNAIL_WIDTH}px-${encoded}.jpg`
    : `${THUMBNAIL_WIDTH}px-${encoded}`
}

/**
 * Commons renders thumbnails only at standard widths, and this one is the
 * smallest above twice the photo's 96px
 */
const THUMBNAIL_WIDTH = 250
