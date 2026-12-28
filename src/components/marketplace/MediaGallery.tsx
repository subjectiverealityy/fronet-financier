import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { OfferMedia } from '@/types'

// Photos and videos of a deployment: swipe or use the arrows, and open full screen.
// Renders nothing when the offer has no media.
export default function MediaGallery({ media, title }: { media?: OfferMedia[]; title: string }) {
  const [index, setIndex] = useState(0)
  const [fullscreen, setFullscreen] = useState(false)
  if (!media?.length) return null

  return (
    <div className="relative aspect-[16/9] bg-surface-2 border-b border-border overflow-hidden">
      <Slides media={media} index={index} onIndex={setIndex} fit="cover" />
      <Arrows count={media.length} index={index} onIndex={setIndex} />
      {/* Hidden on videos, where they'd sit on top of the video's progress bar. */}
      {media[index]?.type !== 'video' && <Dots count={media.length} index={index} />}
      <button
        type="button"
        onClick={() => setFullscreen(true)}
        aria-label="View full screen"
        className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/55 backdrop-blur-sm text-white flex items-center justify-center hover:bg-black/70"
      >
        {/* Expand */}
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        </svg>
      </button>
      {fullscreen && (
        <FullscreenGallery
          media={media}
          title={title}
          index={index}
          onIndex={setIndex}
          onClose={() => setFullscreen(false)}
        />
      )}
    </div>
  )
}

// ─── Full screen ─────────────────────────────────────────────────────────────

function FullscreenGallery({ media, title, index, onIndex, onClose }: {
  media: OfferMedia[]
  title: string
  index: number
  onIndex: (index: number) => void
  onClose: () => void
}) {
  const closeRef = useRef<HTMLButtonElement>(null)

  // Arrow keys move between items, Escape closes; the page behind doesn't scroll.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      opener?.focus()
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft' && index > 0) onIndex(index - 1)
      if (e.key === 'ArrowRight' && index < media.length - 1) onIndex(index + 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, media.length, onIndex, onClose])

  // Rendered on <body> so no card styles (overflow, transforms) can clip it.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} photos`}
      className="fixed inset-0 z-50 bg-black flex flex-col animate-fade-up safe-top safe-bottom"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-white">
        <div className="min-w-0">
          <p className="text-sm font-medium truncate">{title}</p>
          <p className="text-xs text-white/60">{index + 1} of {media.length}</p>
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close full screen"
          className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 flex-shrink-0"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <div className="relative flex-1 min-h-0">
        <Slides media={media} index={index} onIndex={onIndex} fit="contain" />
        <Arrows count={media.length} index={index} onIndex={onIndex} large />
      </div>
      <div className="relative h-10 flex-shrink-0">
        <Dots count={media.length} index={index} />
      </div>
    </div>,
    document.body,
  )
}

// ─── Pieces ──────────────────────────────────────────────────────────────────

// A swipeable row of items. Swiping updates the index; changing the index
// (arrows, keys) scrolls to it.
function Slides({ media, index, onIndex, fit }: {
  media: OfferMedia[]
  index: number
  onIndex: (index: number) => void
  fit: 'cover' | 'contain'
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const firstIndex = useRef(index)

  // Open at the current item without animating (full screen opens mid-gallery).
  useEffect(() => {
    const track = trackRef.current
    if (track) track.scrollLeft = firstIndex.current * track.clientWidth
  }, [])

  useEffect(() => {
    const track = trackRef.current
    if (!track) return
    if (Math.round(track.scrollLeft / track.clientWidth) !== index) {
      track.scrollTo({ left: index * track.clientWidth, behavior: 'smooth' })
    }
    // Stop any video that's no longer showing.
    track.querySelectorAll<HTMLElement>('[data-slide]').forEach((slide, i) => {
      if (i !== index) slide.querySelector('video')?.pause()
    })
  }, [index])

  return (
    <div
      ref={trackRef}
      onScroll={(e) => {
        const track = e.currentTarget
        const current = Math.round(track.scrollLeft / track.clientWidth)
        if (current !== index) onIndex(current)
      }}
      className="tabs-scroll absolute inset-0 flex overflow-x-auto snap-x snap-mandatory"
    >
      {media.map((item, i) => (
        <div
          key={`${item.url}-${i}`}
          data-slide
          role="group"
          aria-roledescription="slide"
          aria-label={`${i + 1} of ${media.length}`}
          className="w-full h-full flex-shrink-0 snap-center snap-always"
        >
          {item.type === 'video' ? (
            <video
              src={item.url}
              poster={item.poster}
              controls
              playsInline
              preload="metadata"
              aria-label={item.alt}
              className={`w-full h-full bg-black ${fit === 'cover' ? 'object-cover' : 'object-contain'}`}
            />
          ) : (
            <img
              src={item.url}
              alt={item.alt ?? ''}
              loading="lazy"
              draggable={false}
              className={`w-full h-full select-none ${fit === 'cover' ? 'object-cover' : 'object-contain'}`}
            />
          )}
        </div>
      ))}
    </div>
  )
}

function Arrows({ count, index, onIndex, large = false }: {
  count: number
  index: number
  onIndex: (index: number) => void
  large?: boolean
}) {
  if (count < 2) return null
  const size = large ? 'w-11 h-11' : 'w-8 h-8'
  const button = `absolute top-1/2 -translate-y-1/2 ${size} rounded-full bg-black/55 backdrop-blur-sm text-white flex items-center justify-center hover:bg-black/70 disabled:opacity-0 transition-opacity`
  return (
    <>
      <button type="button" onClick={() => onIndex(index - 1)} disabled={index === 0} aria-label="Previous" className={`${button} left-2`}>
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
      </button>
      <button type="button" onClick={() => onIndex(index + 1)} disabled={index === count - 1} aria-label="Next" className={`${button} right-2`}>
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </button>
    </>
  )
}

function Dots({ count, index }: { count: number; index: number }) {
  if (count < 2) return null
  return (
    <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex gap-1.5 rounded-pill bg-black/40 px-2 py-1" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={`h-1.5 rounded-full transition-all ${i === index ? 'w-4 bg-white' : 'w-1.5 bg-white/50'}`} />
      ))}
    </div>
  )
}
