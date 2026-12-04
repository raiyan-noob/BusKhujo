/**
 * Standardized Bangladesh intercity district/hub catalog (English & Bangla).
 */
export const BD_LOCATIONS = Object.freeze([
  { slug: "dhaka", nameEn: "Dhaka", nameBn: "ঢাকা", divisionEn: "Dhaka", divisionBn: "ঢাকা" },
  { slug: "chattogram", nameEn: "Chattogram", nameBn: "চট্টগ্রাম", divisionEn: "Chattogram", divisionBn: "চট্টগ্রাম" },
  { slug: "coxs-bazar", nameEn: "Cox's Bazar", nameBn: "কক্সবাজার", divisionEn: "Chattogram", divisionBn: "চট্টগ্রাম" },
  { slug: "sylhet", nameEn: "Sylhet", nameBn: "সিলেট", divisionEn: "Sylhet", divisionBn: "সিলেট" },
  { slug: "rajshahi", nameEn: "Rajshahi", nameBn: "রাজশাহী", divisionEn: "Rajshahi", divisionBn: "রাজশাহী" },
  { slug: "khulna", nameEn: "Khulna", nameBn: "খুলনা", divisionEn: "Khulna", divisionBn: "খুলনা" },
  { slug: "rangpur", nameEn: "Rangpur", nameBn: "রংপুর", divisionEn: "Rangpur", divisionBn: "রংপুর" },
  { slug: "barishal", nameEn: "Barishal", nameBn: "বরিশাল", divisionEn: "Barishal", divisionBn: "বরিশাল" },
  { slug: "mymensingh", nameEn: "Mymensingh", nameBn: "ময়মনসিংহ", divisionEn: "Mymensingh", divisionBn: "ময়মনসিংহ" },
  { slug: "cumilla", nameEn: "Cumilla", nameBn: "কুমিল্লা", divisionEn: "Chattogram", divisionBn: "চট্টগ্রাম" },
  { slug: "bogura", nameEn: "Bogura", nameBn: "বগুড়া", divisionEn: "Rajshahi", divisionBn: "রাজশাহী" },
  { slug: "jessore", nameEn: "Jashore", nameBn: "যশোর", divisionEn: "Khulna", divisionBn: "খুলনা" },
  { slug: "dinajpur", nameEn: "Dinajpur", nameBn: "দিনাজপুর", divisionEn: "Rangpur", divisionBn: "রংপুর" },
  { slug: "tangail", nameEn: "Tangail", nameBn: "টাঙ্গাইল", divisionEn: "Dhaka", divisionBn: "ঢাকা" },
  { slug: "noakhali", nameEn: "Noakhali", nameBn: "নোয়াখালী", divisionEn: "Chattogram", divisionBn: "চট্টগ্রাম" },
  { slug: "kushtia", nameEn: "Kushtia", nameBn: "কুষ্টিয়া", divisionEn: "Khulna", divisionBn: "খুলনা" },
  { slug: "pabna", nameEn: "Pabna", nameBn: "পাবনা", divisionEn: "Rajshahi", divisionBn: "রাজশাহী" },
  { slug: "faridpur", nameEn: "Faridpur", nameBn: "ফরিদপুর", divisionEn: "Dhaka", divisionBn: "ঢাকা" },
]);

/**
 * Idempotently upserts standardized Bangladesh intercity hubs into `locations`.
 *
 * @param {import("mongodb").Db} db
 * @returns {Promise<{ upsertedCount: number, matchedCount: number, totalCatalog: number }>}
 */
export async function seedLocations(db) {
  const now = new Date();
  const operations = BD_LOCATIONS.map((loc) => ({
    updateOne: {
      filter: { slug: loc.slug },
      update: {
        $set: {
          nameEn: loc.nameEn,
          nameBn: loc.nameBn,
          divisionEn: loc.divisionEn,
          divisionBn: loc.divisionBn,
          isActive: true,
        },
        $setOnInsert: {
          slug: loc.slug,
          createdAt: now,
        },
      },
      upsert: true,
    },
  }));

  const result = await db.collection("locations").bulkWrite(operations, { ordered: false });
  return {
    upsertedCount: result.upsertedCount,
    matchedCount: result.matchedCount,
    totalCatalog: BD_LOCATIONS.length,
  };
}
