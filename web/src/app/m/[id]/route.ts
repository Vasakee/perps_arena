import { NextResponse } from "next/server";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return NextResponse.redirect(
    new URL(`/?m=${encodeURIComponent(id)}`, req.url)
  );
}
