// The texts and pictures of an ad: their checks and sizes.
import i18n from '../../../i18n'
import {isValidUrl} from '../../dna/utils'
import {resizeImageToArrayBuffer} from '../../../shared/utils/image-canvas'

export const adImageThumbSrc = (ad) =>
  typeof ad.thumb === 'string'
    ? ad.thumb
    : ad.thumb && URL.createObjectURL(ad.thumb)

// The side of an ad's picture as the app stores it (a square), whatever was uploaded.
export const AD_MEDIA_SIZE = 320

export async function compressAdImage(
  // eslint-disable-next-line no-shadow
  bytes,
  {width = 80, height = 80, type} = {width: 80, height: 80, type: 'image/jpeg'}
) {
  return resizeImageToArrayBuffer(bytes, {
    width,
    height,
    type,
    quality: type === 'image/png' ? 0.92 : 0.6,
    exact: false,
  })
}

export function validateAd(ad) {
  return {
    title: validateAdTitle(ad.title),
    desc: validateAdDesc(ad.desc),
    url: validateAdUrl(ad.url),
    thumb: validateAdThumb(ad.thumb),
    media: validateAdMedia(ad.media),
  }
}

function validateAdTitle(title) {
  if (typeof title !== 'string' || title.trim().length < 1) {
    return i18n.t('Title cannot be empty')
  }

  if (title.trim().length > 40) {
    return i18n.t('Title should be less than 40 characters long')
  }
}

function validateAdDesc(desc) {
  if (typeof desc !== 'string' || desc.trim().length < 1) {
    return i18n.t('Description cannot be empty')
  }

  if (desc.trim().length > 70) {
    return i18n.t('Description should be less than 70 characters long')
  }
}

function validateAdUrl(url) {
  if (typeof url !== 'string' || !isValidUrl(url)) {
    return i18n.t('URL must start with http, https or dna')
  }
}

function validateAdThumb(thumb) {
  if (!isValidImage(thumb)) {
    return i18n.t('Ad thumbnail cannot be empty')
  }

  if (isExceededImageSize(thumb)) {
    return i18n.t('Ad thumbnail should be less than 1MB')
  }
}

function validateAdMedia(media) {
  if (!isValidImage(media)) {
    return i18n.t('Ad media cannot be empty')
  }

  if (isExceededImageSize(media)) {
    return i18n.t('Ad media should be less than 1MB')
  }
}

export function isValidImage(image) {
  if (typeof window !== 'undefined') {
    return image instanceof File && image.size > 0
  }

  return false
}

function isExceededImageSize(image) {
  return image.size > 1024 * 1024
}

export const adFallbackSrc = '/static/body-medium-pic-icn.svg'
