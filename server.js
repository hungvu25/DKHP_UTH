const express = require('express');
const cors = require('cors');
const path = require('path');

// Use native fetch if available (Node.js 18+), otherwise use node-fetch
let fetch;
try {
    // Try to use native fetch (Node.js 18+)
    fetch = globalThis.fetch;
    if (!fetch) {
        fetch = require('node-fetch');
    }
} catch (e) {
    fetch = require('node-fetch');
}

const app = express();
const PORT = 3000;
const API_BASE_URL = 'https://portal.ut.edu.vn/api/v1/dkhp';

// Auto-register state management
const autoRegisterSessions = new Map(); // key: idLopHocPhan, value: { intervalId, token, attemptCount, status, lastUpdate }

// Enable CORS for all routes
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

// Generic API call endpoint - forward all requests to UTH API
app.all('/api/call/*', async (req, res) => {
    try {
        const apiPath = req.params[0]; // Get everything after /api/call/
        
        // Get query string from original request
        const queryString = req.url.split('?')[1] || '';
        
        // Special handling for login (different base URL)
        let targetUrl;
        if (apiPath === 'login') {
            targetUrl = 'https://portal.ut.edu.vn/api/v1/user/login';
        } else {
            targetUrl = `${API_BASE_URL}/${apiPath}`;
        }
        
        // Append query string if exists
        if (queryString) {
            targetUrl += `?${queryString}`;
        }
        
        // Get authorization header
        const authHeader = req.headers.authorization;
        
        console.log(`[API CALL] ${req.method} ${apiPath}${queryString ? '?' + queryString : ''}`);
        console.log(`[TARGET] ${targetUrl}`);
        
        // Prepare headers
        const headers = {
            'Accept': 'application/json, text/plain, */*',
            'Content-Type': 'application/json',
            'Host': 'portal.ut.edu.vn',
            'Origin': 'https://portal.ut.edu.vn',
            'Referer': 'https://portal.ut.edu.vn/dashboard',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        };
        
        if (authHeader) {
            headers['Authorization'] = authHeader;
        }
        
        // Prepare fetch options
        const method = req.method;
        const fetchOptions = {
            method: method,
            headers: headers
        };
        
        // Add body for POST, PUT, PATCH
        if (['POST', 'PUT', 'PATCH'].includes(method)) {
            if (req.body && Object.keys(req.body).length > 0) {
                fetchOptions.body = JSON.stringify(req.body);
            } else {
                fetchOptions.body = JSON.stringify({});
            }
        }
        
        const response = await fetch(targetUrl, fetchOptions);
        const data = await response.json();
        
        console.log(`[RESULT] Status: ${response.status}, Success: ${data.success || 'N/A'}`);
        
        res.status(response.status).json(data);
    } catch (error) {
        console.error('[API ERROR]', error.message);
        res.status(500).json({ error: error.message, success: false });
    }
});

// Legacy proxy endpoint (kept for compatibility)
app.use('/api/proxy', async (req, res) => {
    try {
        const targetUrl = req.query.url;
        
        if (!targetUrl) {
            return res.status(400).json({ error: 'Missing url parameter' });
        }

        // Get authorization header from request
        const authHeader = req.headers.authorization;
        
        // Parse target URL to get the correct host
        const targetUrlObj = new URL(targetUrl);
        const targetHost = targetUrlObj.host;
        
        // Prepare headers for the target API
        const headers = {
            'Accept': 'application/json, text/plain, */*',
            'Content-Type': 'application/json',
            'Host': targetHost,
            'Origin': targetUrlObj.origin,
            'Referer': `${targetUrlObj.origin}/dashboard`,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        };
        
        // Forward Authorization header if provided
        if (authHeader) {
            headers['Authorization'] = authHeader;
        }
        
        // Log for debugging (can be removed in production)
        console.log('Forwarding request to:', targetUrl);
        console.log('Authorization header:', authHeader ? 'Present' : 'Missing');

        // Forward the request
        const method = req.method || 'GET';
        const methodsWithBody = ['POST', 'PUT', 'PATCH'];
        const fetchOptions = {
            method: method,
            headers: headers
        };
        
        // Only add body for methods that support it
        if (methodsWithBody.includes(method)) {
            // If body exists and is an object, stringify it
            if (req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0) {
                fetchOptions.body = JSON.stringify(req.body);
            }
            // If body is already a string, use it directly
            else if (req.body && typeof req.body === 'string') {
                fetchOptions.body = req.body;
            }
            // For POST requests, if no body provided, send empty object
            else if (method === 'POST') {
                fetchOptions.body = JSON.stringify({});
            }
        }
        
        console.log('Request body:', fetchOptions.body);
        
        const response = await fetch(targetUrl, fetchOptions);

        const data = await response.json();
        res.status(response.status).json(data);
    } catch (error) {
        console.error('Proxy error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Auto-register endpoints
app.post('/api/auto-register/start', (req, res) => {
    const { idLopHocPhan, maLopHocPhan, tenMonHoc, token, interval = 400 } = req.body;
    
    if (!idLopHocPhan || !token) {
        return res.status(400).json({ success: false, message: 'Missing required parameters' });
    }
    
    // Check if already running
    if (autoRegisterSessions.has(idLopHocPhan)) {
        return res.json({ success: false, message: 'Auto-register already running for this class' });
    }
    
    console.log(`Starting auto-register for ${tenMonHoc} (ID: ${idLopHocPhan})`);
    
    let attemptCount = 0;
    
    // Create session
    const session = {
        idLopHocPhan,
        maLopHocPhan,
        tenMonHoc,
        token,
        attemptCount: 0,
        status: 'running',
        lastUpdate: new Date().toISOString(),
        startTime: new Date().toISOString(),
        intervalId: null
    };
    
    // Start auto-register interval
    const intervalId = setInterval(async () => {
        attemptCount++;
        session.attemptCount = attemptCount;
        session.lastUpdate = new Date().toISOString();
        
        try {
            const targetUrl = `${API_BASE_URL}/dangKyLopHocPhan?idLopHocPhan=${idLopHocPhan}`;
            
            const response = await fetch(targetUrl, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/json, text/plain, */*',
                    'Content-Type': 'application/json',
                    'Host': 'portal.ut.edu.vn',
                    'Origin': 'https://portal.ut.edu.vn',
                    'Referer': 'https://portal.ut.edu.vn/dashboard'
                },
                body: JSON.stringify({})
            });
            
            const data = await response.json();
            
            if (data.success) {
                console.log(`✅ SUCCESS! Registered ${tenMonHoc} after ${attemptCount} attempts`);
                clearInterval(intervalId);
                session.status = 'success';
                session.lastUpdate = new Date().toISOString();
                session.successMessage = `Đăng ký thành công sau ${attemptCount} lần thử`;
                // Keep session for 5 minutes for status check
                setTimeout(() => autoRegisterSessions.delete(idLopHocPhan), 300000);
            } else if (data.message && (data.message.includes('đã đăng ký') || data.message.includes('Đã đăng ký'))) {
                console.log(`✅ Already registered: ${tenMonHoc}`);
                clearInterval(intervalId);
                session.status = 'already_registered';
                session.lastUpdate = new Date().toISOString();
                setTimeout(() => autoRegisterSessions.delete(idLopHocPhan), 300000);
            } else {
                console.log(`Attempt ${attemptCount}: ${data.message || 'Failed'}`);
                session.lastMessage = data.message;
            }
        } catch (error) {
            console.error(`Attempt ${attemptCount} error:`, error.message);
            session.lastError = error.message;
            session.lastUpdate = new Date().toISOString();
        }
    }, interval);
    
    session.intervalId = intervalId;
    autoRegisterSessions.set(idLopHocPhan, session);
    
    res.json({ 
        success: true, 
        message: 'Auto-register started',
        session: {
            idLopHocPhan,
            status: 'running',
            interval
        }
    });
});

app.post('/api/auto-register/stop', (req, res) => {
    const { idLopHocPhan } = req.body;
    
    if (!idLopHocPhan) {
        return res.status(400).json({ success: false, message: 'Missing idLopHocPhan' });
    }
    
    const session = autoRegisterSessions.get(idLopHocPhan);
    
    if (!session) {
        return res.json({ success: false, message: 'No active session found' });
    }
    
    if (session.intervalId) {
        clearInterval(session.intervalId);
        console.log(`Stopped auto-register for ${session.tenMonHoc} after ${session.attemptCount} attempts`);
    }
    
    autoRegisterSessions.delete(idLopHocPhan);
    
    res.json({ 
        success: true, 
        message: 'Auto-register stopped',
        attemptCount: session.attemptCount
    });
});

app.get('/api/auto-register/status/:idLopHocPhan', (req, res) => {
    const { idLopHocPhan } = req.params;
    const session = autoRegisterSessions.get(parseInt(idLopHocPhan));
    
    if (!session) {
        return res.json({ 
            success: true,
            running: false,
            message: 'No active session'
        });
    }
    
    res.json({
        success: true,
        running: session.status === 'running',
        status: session.status,
        attemptCount: session.attemptCount,
        lastUpdate: session.lastUpdate,
        startTime: session.startTime,
        lastMessage: session.lastMessage,
        lastError: session.lastError,
        successMessage: session.successMessage
    });
});

app.get('/api/auto-register/status', (req, res) => {
    const sessions = Array.from(autoRegisterSessions.entries()).map(([id, session]) => ({
        idLopHocPhan: id,
        tenMonHoc: session.tenMonHoc,
        status: session.status,
        attemptCount: session.attemptCount,
        lastUpdate: session.lastUpdate,
        startTime: session.startTime
    }));
    
    res.json({
        success: true,
        activeSessions: sessions.length,
        sessions
    });
});

// Serve index.html for all routes (SPA routing)
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
    console.log(`Open http://localhost:${PORT} in your browser`);
});
