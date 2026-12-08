import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://cgxvcsjisfobbpbtjxbh.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Hwea08gJQezE_IaG3laGdg__WpR-hCE';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
