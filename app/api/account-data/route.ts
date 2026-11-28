import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase-server'

export async function DELETE(
  request: Request,
) {
  const { error } = await supabaseServer
    .from('account-data')
    .delete()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ message: 'Account data deleted' }, { status: 200 })
}
