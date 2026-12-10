import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "./env";

const PUBLIC_PATHS = ["/login", "/forgot-password"];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Refresh session Supabase và chặn người chưa đăng nhập (kiểm tra lạc quan).
 * Phân quyền thật nằm ở Data Access Layer (src/lib/auth.ts) và RLS.
 */
export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const env = getSupabaseEnv();

  if (!env) {
    // Chưa cấu hình Supabase: chỉ cho vào trang đăng nhập (trang này hiển thị hướng dẫn).
    if (isPublic(pathname)) return NextResponse.next({ request });
    return NextResponse.redirect(new URL("/login", request.url));
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(env.url, env.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
      },
    },
  });

  // Không chèn code giữa createServerClient và getClaims().
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);

  // Chuyển hướng nhưng giữ cookie session vừa được refresh.
  const redirectTo = (url: URL) => {
    const res = NextResponse.redirect(url);
    for (const cookie of response.cookies.getAll()) res.cookies.set(cookie);
    return res;
  };

  // Tài khoản bị khoá / không có profile: DAL chuyển về /login?reason=inactive → đăng xuất tại đây
  // (proxy ghi được cookie), tránh vòng lặp /login ↔ /.
  if (signedIn && pathname === "/login" && request.nextUrl.searchParams.get("reason") === "inactive") {
    await supabase.auth.signOut();
    return response;
  }

  if (!signedIn && !isPublic(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return redirectTo(url);
  }

  if (signedIn && isPublic(pathname)) {
    return redirectTo(new URL("/", request.url));
  }

  return response;
}
