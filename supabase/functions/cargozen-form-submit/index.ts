import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const allowedFields: Record<string, string[]> = {
  customer: ["businessName","businessType","gstin","website","contactName","designation","email","phone","city","state","address","services","monthlyVolume","cargoType","pickup","delivery","requirements","consent"],
  transporter: ["companyName","partnerType","gstin","website","address","contactName","designation","email","phone","whatsapp","baseCity","fleetSize","vehicleOwnership","vehicleTypes","specialVehicles","services","coverage","lanes","availability","tracking","notes","consent"],
};

function cleanValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.slice(0, 30).map(cleanValue);
  if (typeof value === "string") return value.trim().slice(0, 1500);
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (body: Record<string, unknown>, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const raw = await req.text();
    if (raw.length > 20000) return json({ error: "Submission is too large" }, 413);
    const body = JSON.parse(raw);
    const formType = body?.form_type;
    const fields = allowedFields[formType];
    if (!fields || !body?.payload || typeof body.payload !== "object" || Array.isArray(body.payload)) {
      return json({ error: "Invalid form submission" }, 400);
    }

    const payload: Record<string, unknown> = {};
    for (const key of fields) {
      if (Object.prototype.hasOwnProperty.call(body.payload, key)) {
        payload[key] = cleanValue(body.payload[key]);
      }
    }
    if (payload.consent !== "on" && payload.consent !== true) {
      return json({ error: "Consent is required" }, 400);
    }

    const required = formType === "customer"
      ? ["businessName","contactName","email","phone","city","state"]
      : ["companyName","partnerType","contactName","email","phone","baseCity","fleetSize","vehicleOwnership","coverage","lanes"];
    for (const key of required) {
      if (typeof payload[key] !== "string" || !(payload[key] as string).trim()) {
        return json({ error: "Please complete all required fields" }, 400);
      }
    }

    const email = String(payload.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Please enter a valid email address" }, 400);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) return json({ error: "Submission service is not configured" }, 500);

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await supabase.from("form_submissions").insert({
      form_type: formType,
      payload,
    });
    if (error) {
      console.error("CargoZen form insert failed:", error.message);
      return json({ error: "Could not save your registration" }, 500);
    }
    return json({ success: true }, 201);
  } catch (error) {
    console.error("CargoZen submission error:", error);
    return json({ error: "Invalid submission. Please try again." }, 400);
  }
});
