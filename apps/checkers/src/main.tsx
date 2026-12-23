import { Component, StrictMode, Suspense, lazy, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/corben/700.css'
import '@fontsource-variable/rethink-sans'
import './style.css'
import { Home } from './pages/Home.tsx'
import { Link, usePath } from './router.tsx'
import { sync } from './sync.ts'
import { Header } from './ui/bits.tsx'

const page = <T extends object>(load: () => Promise<unknown>, name: string) =>
  lazy(() => load().then(m => ({ default: (m as Record<string, React.ComponentType<T>>)[name] })))
const Quilt = page(() => import('./pages/Quilt.tsx'), 'QuiltPage')
const Lesson = page<{ id: string }>(() => import('./pages/Lesson.tsx'), 'Lesson')
const Play = page(() => import('./pages/Play.tsx'), 'Play')
const Review = page<{ id: string }>(() => import('./pages/Review.tsx'), 'Review')
const Shots = page(() => import('./pages/Shots.tsx'), 'Shots')
const Practice = page(() => import('./pages/Practice.tsx'), 'Practice')
const Openings = page(() => import('./pages/Openings.tsx'), 'Openings')
const Endings = page(() => import('./pages/Endings.tsx'), 'Endings')
const Friend = page(() => import('./pages/Friend.tsx'), 'Friend')
const OnlineTable = page<{ code: string }>(() => import('./pages/Friend.tsx'), 'OnlineTable')
const Cloth = page(() => import('./pages/Cloth.tsx'), 'Cloth')
const Account = page(() => import('./pages/Account.tsx'), 'Account')
const About = page(() => import('./pages/About.tsx'), 'About')

const TITLES: Record<string, string> = { quilt: 'Your quilt', lesson: 'Lesson', play: 'Play', review: 'Your game', practice: 'Practice', shots: 'Shots', openings: 'Openings', endings: 'Endings', friend: 'With a friend', t: 'Table', cloth: 'My cloth', account: 'Your account', about: 'About' }
/** A page that fails to load or draw says so, instead of leaving the screen blank. */
class Catch extends Component<{ children: React.ReactNode }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  render() {
    if (!this.state.bad) return this.props.children
    return <main className="plain"><h1>The thread snapped</h1><p>Check your connection, then load the page again. Your games and progress are safe.</p><button className="pill" onClick={() => location.reload()}>Load it again</button></main>
  }
}
function App() {
  const [, first = '', id = ''] = usePath().split('?')[0].split('/')
  useEffect(() => { document.title = TITLES[first] ? `${TITLES[first]} | Hopstitch` : 'Hopstitch: learn checkers stitch by stitch' }, [first])
  const body = () => {
    switch (first) {
      case '': return <Home />
      case 'quilt': return <Quilt />
      case 'lesson': return <Lesson key={id} id={id} />
      case 'play': return <Play />
      case 'review': return <Review key={id} id={id} />
      case 'practice': return <Practice />
      case 'shots': return <Shots />
      case 'openings': return <Openings />
      case 'endings': return <Endings />
      case 'friend': return <Friend />
      case 't': return <OnlineTable key={id} code={id.toUpperCase()} />
      case 'cloth': return <Cloth />
      case 'account': return <Account />
      case 'about': return <About />
      default: return <main className="plain"><h1>Nothing is sewn here</h1><p>This page does not exist.</p><Link to="/" className="pill">Go to the start</Link></main>
    }
  }
  return <>{first && <Header />}<Catch key={first}><Suspense fallback={<main className="plain" aria-busy="true"><p>Threading the needle.</p></main>}>{body()}</Suspense></Catch></>
}
// Tells public/boot.js to stand down.
document.documentElement.dataset.started = '1'
// After a deploy, an open tab may ask for a page file that is gone. Load the new version, but not in a loop.
window.addEventListener('vite:preloadError', e => {
  // Up to six tries within a minute, each a little later than the last. After that the page says so.
  const [first, tries] = (sessionStorage.getItem('reloaded') ?? '0 0').split(' ').map(Number)
  const fresh = Date.now() - first > 60_000
  if (!fresh && tries >= 6) return
  e.preventDefault()
  sessionStorage.setItem('reloaded', fresh ? `${Date.now()} 1` : `${first} ${tries + 1}`)
  setTimeout(() => location.reload(), 700 + (fresh ? 0 : tries) * 500)
})
sync.start()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
