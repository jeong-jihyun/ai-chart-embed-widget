// 공개 키는 화면에 드러나도 되는 값이다. 내 것만 보이게 막는 일은 DB 규칙(RLS)이 한다.
export const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://vvnbwfkmjaxgwjfrrbvk.supabase.co";
export const SB_KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY || "sb_publishable_euxWhCbSijGQmKVjqc5imQ_sxpbcxJ_";
