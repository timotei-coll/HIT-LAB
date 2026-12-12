import React from 'react'
import { createRoot } from 'react-dom/client'
import RomaniaMap from './RomaniaMap.jsx'

createRoot(document.getElementById('root')).render(
  <RomaniaMap
    songId="4909b897cd72"
    seed={42}
  />
)