import { NextResponse } from "next/server";

export async function GET(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  return NextResponse.redirect(
    new URL(`/?r=${encodeURIComponent(code)}`, req.url)
  );
}
