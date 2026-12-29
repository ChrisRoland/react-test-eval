import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { TicketBoard } from './components/TicketBoard'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TicketBoard />
  </StrictMode>,
)
