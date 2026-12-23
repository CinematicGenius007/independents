import { matchClient } from './net.ts'
export const server = matchClient(import.meta.env.DEV || location.hostname === 'localhost' ? 'http://localhost:8791' : 'https://chess-backend.cinematicgenius007.com')
