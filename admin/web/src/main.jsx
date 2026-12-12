// Admin entry: Clerk sign-in, then the owner-only admin app.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { AdminShell } from './AdminShell.jsx';
import './admin.css';

createRoot(document.getElementById('root')).render(<AdminShell />);
