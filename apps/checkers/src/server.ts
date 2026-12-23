import { matchClient } from './net.ts'
export const server = matchClient(import.meta.env.DEV || location.hostname === 'localhost' ? 'http://localhost:8792' : 'https://checkers-backend.cinematicgenius007.com')
