const BASE = "https://api.dicebear.com/11.x";

export const AVATARS = [
    { id: "avatar-m1", label: "Alex", category: "male", src: `${BASE}/avataaars/svg?seed=mozhify-m1` },
    { id: "avatar-m2", label: "Rohan", category: "male", src: `${BASE}/avataaars/svg?seed=mozhify-m2` },
    { id: "avatar-m3", label: "Kabir", category: "male", src: `${BASE}/avataaars/svg?seed=mozhify-m3` },
    { id: "avatar-m4", label: "Leo", category: "male", src: `${BASE}/avataaars/svg?seed=mozhify-m4` },
    { id: "avatar-f1", label: "Maya", category: "female", src: `${BASE}/avataaars/svg?seed=mozhify-f1` },
    { id: "avatar-f2", label: "Diya", category: "female", src: `${BASE}/avataaars/svg?seed=mozhify-f2` },
    { id: "avatar-f3", label: "Nadia", category: "female", src: `${BASE}/avataaars/svg?seed=mozhify-f3` },
    { id: "avatar-f4", label: "Aria", category: "female", src: `${BASE}/avataaars/svg?seed=mozhify-f4` },
];

export const AI_AVATAR = {
    id: "avatar-ai",
    label: "AI Coach",
    category: "ai",
    src: `${BASE}/bottts-neutral/svg?seed=mozhify-coach`,
};

export const ALLOWED_AVATAR_IDS = [
    ...AVATARS.map((a) => a.id),
    AI_AVATAR.id,
];

export function getAvatarById(id) {
    if (id === AI_AVATAR.id) return AI_AVATAR;
    return AVATARS.find((a) => a.id === id) || AVATARS[0];
}