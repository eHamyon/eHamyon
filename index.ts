import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
}

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders })
}

async function hashKey(value: string) {
  const bytes = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return respond({ error: 'METHOD_NOT_ALLOWED' }, 405)
  const contentLength = Number(request.headers.get('content-length') || 0)
  if (contentLength > 4096) return respond({ error: 'INVALID_REQUEST' }, 413)

  const projectUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!projectUrl || !anonKey || !serviceRoleKey) {
    console.error('Username login function is missing Supabase environment settings.')
    return respond({ error: 'SERVICE_UNAVAILABLE' }, 503)
  }

  let body: { username?: unknown; password?: unknown }
  try {
    body = await request.json()
  } catch {
    return respond({ error: 'INVALID_REQUEST' }, 400)
  }
  if (typeof body.username !== 'string' || typeof body.password !== 'string') {
    return respond({ error: 'INVALID_REQUEST' }, 400)
  }
  const username = body.username.trim().toLowerCase()
  if (!/^[a-z0-9._-]{3,30}$/.test(username) || body.password.length < 1 || body.password.length > 256) {
    return respond({ error: 'INVALID_REQUEST' }, 400)
  }

  try {
    const forwardedIp = request.headers.get('x-forwarded-for')?.split(',')[0].trim()
      || request.headers.get('cf-connecting-ip')?.trim()
    const admin = createClient(projectUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const usernameIpKey = await hashKey(`username:${username}|ip:${forwardedIp || 'unknown'}`)
    const { data: userAllowed, error: usernameLimitError } = await admin.rpc('consume_username_login_limit', {
      p_key_hash: usernameIpKey,
      p_reset: false,
    })
    if (usernameLimitError) {
      console.error('Username login rate-limit check failed.')
      return respond({ error: 'SERVICE_UNAVAILABLE' }, 503)
    }
    if (!userAllowed) return respond({ error: 'TOO_MANY_ATTEMPTS' })

    let ipKey: string | undefined
    if (forwardedIp) {
      ipKey = await hashKey(`ip:${forwardedIp}`)
      const { data: ipAllowed, error: ipLimitError } = await admin.rpc('consume_username_login_limit', {
        p_key_hash: ipKey,
        p_reset: false,
      })
      if (ipLimitError) {
        console.error('IP login rate-limit check failed.')
        return respond({ error: 'SERVICE_UNAVAILABLE' }, 503)
      }
      if (!ipAllowed) return respond({ error: 'TOO_MANY_ATTEMPTS' })
    }

    const { data: profile, error: profileError } = await admin.from('profiles')
      .select('email')
      .eq('username', username)
      .maybeSingle()
    if (profileError) {
      console.error('Username lookup failed.')
      return respond({ error: 'SERVICE_UNAVAILABLE' }, 503)
    }
    if (!profile?.email) return respond({ error: 'INVALID_CREDENTIALS' })

    const authClient = createClient(projectUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { data, error: signInError } = await authClient.auth.signInWithPassword({
      email: profile.email,
      password: body.password,
    })
    if (/email not confirmed/i.test(signInError?.message || '')) return respond({ error: 'EMAIL_NOT_CONFIRMED' })
    if (signInError?.status === 429) return respond({ error: 'TOO_MANY_ATTEMPTS' })
    if (signInError && signInError.status >= 500) {
      console.error('Supabase Auth sign-in failed.')
      return respond({ error: 'SERVICE_UNAVAILABLE' }, 503)
    }
    if (signInError || !data.session) return respond({ error: 'INVALID_CREDENTIALS' })

    const { error: usernameResetError } = await admin.rpc('consume_username_login_limit', {
      p_key_hash: usernameIpKey,
      p_reset: true,
    })
    if (usernameResetError) console.error('Username login rate-limit reset failed.')
    if (ipKey) {
      const { error: ipResetError } = await admin.rpc('consume_username_login_limit', {
        p_key_hash: ipKey,
        p_reset: true,
      })
      if (ipResetError) console.error('IP login rate-limit reset failed.')
    }

    return respond({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    })
  } catch {
    console.error('Username login request could not be completed.')
    return respond({ error: 'SERVICE_UNAVAILABLE' }, 503)
  }
})
