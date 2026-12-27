import { ExternalLink } from 'lucide-react'

const CODE = 'https://github.com/mrayyan6/gymnivore'

/** Says what is real and what is not. Shown on every page of the demo. */
export default function DemoBanner() {
  return (
    <aside aria-label="About this demo" className="flex items-center justify-between gap-3 border-b border-line bg-card px-4 py-2 text-sm">
      <p className="text-soft"><strong className="text-ink">Demo.</strong> Sample data and sample AI answers. Resets each day.</p>
      <a href={CODE} target="_blank" rel="noreferrer" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 font-semibold text-accent">Get the code<ExternalLink aria-hidden size={16} /></a>
    </aside>
  )
}
