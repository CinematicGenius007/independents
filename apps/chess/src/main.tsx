import { Component, StrictMode, Suspense, lazy, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/familjen-grotesk'
import './style.css'
import { DEFS } from './art/paint.ts'
import { Home } from './pages/Home.tsx'
import { Link, usePath } from './router.tsx'
import { sync } from './sync.ts'
import { Header } from './ui/bits.tsx'

const page = <T extends object>(load: () => Promise<unknown>, name: string) =>
  lazy(() => load().then(m => ({ default: (m as Record<string, React.ComponentType<T>>)[name] })))
const Rooms = page(() => import('./pages/Rooms.tsx'), 'Rooms')
const Room = page<{ id: string }>(() => import('./pages/Rooms.tsx'), 'Room')
const Lesson = page<{ id: string }>(() => import('./pages/Lesson.tsx'), 'Lesson')
const Play = page(() => import('./pages/Play.tsx'), 'Play')
const Review = page<{ id: string }>(() => import('./pages/Review.tsx'), 'Review')
const Puzzles = page<{ theme: string }>(() => import('./pages/Puzzles.tsx'), 'Puzzles')
const Practice = page(() => import('./pages/Practice.tsx'), 'Practice')
const Openings = page(() => import('./pages/Openings.tsx'), 'Openings')
const Endings = page<{ id: string }>(() => import('./pages/Endings.tsx'), 'Endings')
const Masters = page<{ id: string }>(() => import('./pages/Masters.tsx'), 'Masters')
const Guide = page<{ id: string }>(() => import('./pages/Guide.tsx'), 'Guide')
const Study = page(() => import('./pages/Study.tsx'), 'Study')
const Friend = page(() => import('./pages/Friend.tsx'), 'Friend')
const OnlineTable = page<{ code: string }>(() => import('./pages/Friend.tsx'), 'OnlineTable')
const Wall = page(() => import('./pages/Wall.tsx'), 'Wall')
const Account = page(() => import('./pages/Account.tsx'), 'Account')
const About = page(() => import('./pages/About.tsx'), 'About')

const TITLES: Record<string, string> = { rooms: 'Rooms', room: 'Room', lesson: 'Lesson', play: 'Play', review: 'Your game', practice: 'Practice', puzzles: 'Puzzles', openings: 'Openings', endings: 'Endings', masters: 'Masters', guide: 'Field guide', study: 'Study', friend: 'With a friend', t: 'Table', wall: 'My wall', account: 'Your account', about: 'About' }
/** A page that fails to load or draw says so, instead of leaving the screen blank. */
class Catch extends Component<{ children: React.ReactNode }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  render() {
    if (!this.state.bad) return this.props.children
    return <main className="plain"><h1>This room did not open</h1><p>Check your connection, then load the page again. Your games and progress are safe.</p><button className="btn" onClick={() => location.reload()}>Load it again</button></main>
  }
}
function App() {
  const [, first = '', id = ''] = usePath().split('?')[0].split('/')
  useEffect(() => { document.title = TITLES[first] ? `${TITLES[first]} | Masterstroke` : 'Masterstroke: learn chess, paint your games' }, [first])
  const body = () => {
    switch (first) {
      case '': return <Home />
      case 'rooms': return <Rooms />
      case 'room': return <Room key={id} id={id} />
      case 'lesson': return <Lesson key={id} id={id} />
      case 'play': return <Play />
      case 'review': return <Review key={id} id={id} />
      case 'practice': return <Practice />
      case 'puzzles': return id === 'missed' ? <Practice /> : <Puzzles key={id} theme={id} />
      case 'openings': return <Openings />
      case 'endings': return <Endings key={id} id={id} />
      case 'masters': return <Masters key={id} id={id} />
      case 'guide': return <Guide key={id} id={id} />
      case 'study': return <Study />
      case 'friend': return <Friend />
      case 't': return <OnlineTable key={id} code={id.toUpperCase()} />
      case 'wall': return <Wall />
      case 'account': return <Account />
      case 'about': return <About />
      default: return <main className="plain"><h1>This wall is empty</h1><p>There is no page here.</p><Link to="/" className="btn">Go to the entrance</Link></main>
    }
  }
  return <>
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs dangerouslySetInnerHTML={{ __html: DEFS }} /></svg>
    {first && <Header />}
    <Catch key={first}><Suspense fallback={<main className="plain" aria-busy="true"><p>Opening the door.</p></main>}>{body()}</Suspense></Catch>
  </>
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
