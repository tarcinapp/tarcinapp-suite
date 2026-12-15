# Books Example — Auth: Identity Provider Configuration

## Overview

The books example uses an **internal RSA keypair** as its identity provider.
EPG validates JWTs signed with the private key below using the issuer `books-idp`.

This is for **local development and testing only**. For production, replace
[`configs/core/epg/app-auth.yml`](../configs/core/epg/app-auth.yml) with an
external JWKS provider (Auth0, Keycloak, etc.).

---

## Test Users

Four pre-signed tokens are provided. Each token is valid for 1 year from generation.

### Role structure

Roles follow the pattern: `{appShortcode}.{resource}{.kind}{.operation}.{level}`

The four levels in descending order: **admin > editor > member > visitor**

Each policy checks the highest matching level only (editor check skips if admin, etc.).

| Level | What they can do (entities as example) |
|---|---|
| `admin` | All operations, can set any managed field |
| `editor` | All CRUD, email verified required |
| `member` | Create/read/update/delete own records, email verified required, group ownership restricted to own groups |
| `visitor` | Read-only |

Narrow operation-scoped roles can be granted without widening other permissions:

| Role | Scope |
|---|---|
| `books.reactions.sentiment.delete.admin` | Grants `DELETE` on `sentiment`-kind entity and list reactions only. Satisfies `is_user_admin("delete", {_kind:"sentiment"})` in EPGP. Does **not** match any other operation or kind. Assigned to alice, bob, and carol so they can remove their own sentiments. |

---

### admin — Platform administrator

- **sub**: `user-admin-001`
- **email**: `admin@books.example.com`
- **roles**: `books.admin`
- **groups**: _(none)_

Can do everything across all resources. Use for seeding, approving books, and admin operations.

```
eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyLWFkbWluLTAwMSIsImlzcyI6ImJvb2tzLWlkcCIsImlhdCI6MTc5Njc1MzQ1MCwiZXhwIjoxODI4Mjg5NDUwLCJlbWFpbCI6ImFkbWluQGJvb2tzLmV4YW1wbGUuY29tIiwiZW1haWxfdmVyaWZpZWQiOnRydWUsInJvbGVzIjpbImJvb2tzLmFkbWluIl0sImdyb3VwcyI6W119.OiY4RVaFxPI0dLUXGUJLBX57hG6Uqk8bxNTtvIwMiu-tsToDKkH0Y6-NRPIH-u3Zo7uLWT0uN20ZsXDhs5honajUPfy0zYOuhPRqvHc-wX4MIN2eW8HMGuGol934VIBNUU_1C6gDV0uLUP89yTT5pfZkrI8M3X7oKQmWwirSkNaZ9eTB0evh47z-kBTRLVcXT_tKMMs_Oz6fVn7N-85Uasjtnz0T_HzA0sTYdbCGzvOGoMJ6Jhi6IHKxLB6wtxSqOBwd0iku5uq3oP0khHI3-AVj4UO8Nry-sANG5JW-xhya9tE-w5_YObm1keK97_Any4abDsaRD0BK94nIy4bPzA
```

---

### alice — Cataloguer (editor)

- **sub**: `user-alice-002`
- **email**: `alice@books.example.com`
- **roles**: `books.entities.editor`, `books.lists.editor`, `books.relations.editor`, `books.listReactions.editor`, `books.entityReactions.editor`, `books.reactions.sentiment.delete.admin`
- **groups**: `cataloguers`

Can create and edit all books, bookshelves, memberships and sentiments. Cannot approve books (_validFromDateTime requires admin). Member of the `cataloguers` group — can assign `_ownerGroups: ["cataloguers"]` to records.

```
eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyLWFsaWNlLTAwMiIsImlzcyI6ImJvb2tzLWlkcCIsImlhdCI6MTc5Njc1MzQ1MCwiZXhwIjoxODI4Mjg5NDUwLCJlbWFpbCI6ImFsaWNlQGJvb2tzLmV4YW1wbGUuY29tIiwiZW1haWxfdmVyaWZpZWQiOnRydWUsInJvbGVzIjpbImJvb2tzLmVudGl0aWVzLmVkaXRvciIsImJvb2tzLmxpc3RzLmVkaXRvciIsImJvb2tzLnJlbGF0aW9ucy5lZGl0b3IiLCJib29rcy5saXN0UmVhY3Rpb25zLmVkaXRvciIsImJvb2tzLmVudGl0eVJlYWN0aW9ucy5lZGl0b3IiLCJib29rcy5yZWFjdGlvbnMuc2VudGltZW50LmRlbGV0ZS5hZG1pbiJdLCJncm91cHMiOlsiY2F0YWxvZ3VlcnMiXX0.hJ61Uci-84laTpoQqtM7G8CpywF_8RXNcW_pqyarVYoyXmfhotNZx6rbGrNEwZUbffdTp29neAu3EhYP47RD8ReBnGIpEee3L4ihBIebmHV6NUt4SD0T6YJOa2kZa7zRiZ7TWMq9TLcwGY9dPPkOTRu5DwhM0-pWOk7UPOS52Wy0BlampRgTfcypnZR2yf4d4FIlTN10OkZDd3Uo5rZ1jl959CfR-JtAkDXO09vNFWkvNh2bXoGbaWNbiey2AjFNXWy-t3Xd_9TCwU3W27omfAGBHWe-ZlnBPON84XfMfbEK3i38g3CxU1uCfTvB86Oni0LqgQfuwm3JFk9cTZQI6w
```

---

### bob — Reader (member)

- **sub**: `user-bob-003`
- **email**: `bob@books.example.com`
- **roles**: `books.member`, `books.fields.reactions._validUntilDateTime.update`, `books.reactions.sentiment.delete.admin`
- **groups**: `readers`

Can create community lists, add books to lists (contains), post sentiments on books and lists, and delete their own sentiments. Cannot edit or approve books. Member of the `readers` group.

The `books.fields.reactions._validUntilDateTime.update` field-level role removes `_validUntilDateTime` from the update forbidden list for entity/list reactions, allowing members to deactivate their own records via PATCH.

```
eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyLWJvYi0wMDMiLCJpc3MiOiJib29rcy1pZHAiLCJpYXQiOjE3OTY3NTM0NTAsImV4cCI6MTgyODI4OTQ1MCwiZW1haWwiOiJib2JAYm9va3MuZXhhbXBsZS5jb20iLCJlbWFpbF92ZXJpZmllZCI6dHJ1ZSwicm9sZXMiOlsiYm9va3MubWVtYmVyIiwiYm9va3MuZmllbGRzLnJlYWN0aW9ucy5fdmFsaWRVbnRpbERhdGVUaW1lLnVwZGF0ZSIsImJvb2tzLnJlYWN0aW9ucy5zZW50aW1lbnQuZGVsZXRlLmFkbWluIl0sImdyb3VwcyI6WyJyZWFkZXJzIl19.T25ZzVRl1cwosqoEyEWz555uKLjg_Iq-tWYcGeZYKVRqhVdVBHx1sIogb02xP8WzlTtsN-ZmS95fL2Y8WIV-7zxbI42htca0l8SxsrfCGoO5p5-Ok-if2eKV2MrpBjhRJiPIbYCTa2rcyWx0C2mvK_LvHm8ayJAWy4ikUxMPnzzRUH6S101zosZPv2PG1UZosprWNqf1rjWN7OEzX2da10ftH9B2YT4pC9pRKoodbDUQPvNkq1XOEadYb-hpPKrml3sq8kC2iacFKcJLZ771SQYo2fZCMJh3B-VStVrHF-aNf_YjCrzzduM_kyG9cv3MRHRHFO0he02TMhme4vbTfw
```

---

### carol — Reader (member)

- **sub**: `user-carol-004`
- **email**: `carol@books.example.com`
- **roles**: `books.member`, `books.fields.reactions._validUntilDateTime.update`, `books.reactions.sentiment.delete.admin`
- **groups**: `readers`

Same permissions as bob. Use carol alongside bob to test per-user uniqueness — e.g. both can post a sentiment on the same book independently (one sentiment per user per book).

```
eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyLWNhcm9sLTAwNCIsImlzcyI6ImJvb2tzLWlkcCIsImlhdCI6MTc5Njc1MzQ1MCwiZXhwIjoxODI4Mjg5NDUwLCJlbWFpbCI6ImNhcm9sQGJvb2tzLmV4YW1wbGUuY29tIiwiZW1haWxfdmVyaWZpZWQiOnRydWUsInJvbGVzIjpbImJvb2tzLm1lbWJlciIsImJvb2tzLmZpZWxkcy5yZWFjdGlvbnMuX3ZhbGlkVW50aWxEYXRlVGltZS51cGRhdGUiLCJib29rcy5yZWFjdGlvbnMuc2VudGltZW50LmRlbGV0ZS5hZG1pbiJdLCJncm91cHMiOlsicmVhZGVycyJdfQ.hEGYAcuHNfzIJdIpo0nOxwh4fU21TGEOlApvVFfWIIw22JhRJ6ErI5rRBm30k-lzjFIY7AHfahqHow2k0qlKuaU49quT8ZsBLgcBqnTBZCb4GHx0N2AZpHM9w7I8TeGQVpw_6f6ezZvIkVsHu0qiD6ldVF_sqqJHbH94rmsJkOD3oJS7e-q0lc8UMHVL7fZph7Rq_6AzvpG41g9MppSgfdfN62gJJrNWqo73EbH2sIVE1DE1dhxHbQXdsiTjovsc_9LDeN6KjvMyPsbnjMGTQzhg1GrhBa2ahUpfVjgl726t-HJvKP47CjFLzruac1ndyWYLwCJqYvQJqBOOVXmRHw
```

---

## Usage

Add the token as a Bearer header on every request:

```sh
curl -s http://localhost:8082/api/v1/books \
  -H "Authorization: Bearer <token>"
```

---

## Minting new tokens

To mint a token for a new user or test scenario, use the private key below with any JWT library or tool (e.g. https://jwt.io — paste the private key into the RS256 signing section).

**Issuer must be exactly**: `books-idp`

Required claims: `sub` (user ID), `iss`, `iat`, `exp`, `email`, `email_verified`, `roles` (array), `groups` (array).

### Private key (RSA 2048 — dev/test only, never use in production)

```
-----BEGIN PRIVATE KEY-----
MIIEvwIBADANBgkqhkiG9w0BAQEFAASCBKkwggSlAgEAAoIBAQClXkVaF531p6ML
+5B9I8SEd07c1yv8Hc7L174u3bTnkYZrd4+Zp4vtX/6Q4ixy1VEvxwehn92+WVCM
dNFWHKpcA0jz+7cTJTtJHqkx+MypuvSBVDNP1vqurqDmmqtGpzwlnxHVpofE7RdA
pymIH5O4BWzCLmCZubAy5yRGPTscLAbcpt97yXvIkSjadqmiytY9aM3pqyN0hC8S
VQnhuU9h7mIqGit1R27tyJfT91wA9cqxyNOANuwW0SXWkCQN+wayMh0GsZPPVUfz
K2NLqjsZIs0pjJs/6axyp7qnZ+5Y0aVTEuUdRjwOeGLpnaYT+26DiAElAe/JF36T
ctipq2p3AgMBAAECggEABH+/FUdlNcS8y9upP65Ub2IrlBiKis5ozOTuuKmxfUdZ
R9012/FR/kBJVbnBidJB5jHdBEmsJ7yYU2nuNBCNlflE59ZmUbAGn+OkqMZjEw8S
Dd6zkq1/nncDy6JTnJV6Lm/YdV6VfQcSReEGYTyysSP8pH/MgwIpSAk/1GVgEVEa
GoKdV0CIJxBw5nTxD13JdgtuF5wqPz285HWJKa38jW+ZbjxylzDyrZV0f4o56YWv
1N9gqvOiYhjh2Mom6QiJPUG1a/14/kPj6A40oDXEaLmOQtnsa9m9cAsYvv9DsjfC
MSz4rVs8QG7Jj4sri8Z+ZQJSmr3IA6vzWRvc0YaqUQKBgQDboQLMpwDnCwlFYOXP
rtbQjaV9Kls2IWJ0L34KpRQaToeVgrhDNXLbeQRoSS43JLmgs7pfZk2zm9WSPsSD
2tR+BXztA2TY+moQaTUsUWP6ShaQTmpAkQp+9LjTT02oyac7o/w0RraPh8hdw0RO
9vmsScR0yjn6muoU816/A3TC3wKBgQDAwOwHE7Bm2nLJpTx/KtJzHgvyRF9PeVNj
j+8HY9IdLl9aPt/+aYjJE/m6hs4as82zmobWjHFtpJUR2Gfhydf1GyB8lVV9j7sX
9aEeXbe8EmQcD80HlW9utSJVvgqqbO3Dkse+blYDAgQDqp+JhGCjtwEy5WwaTVbC
oqH3Rz0jaQKBgQDUVHo/XmlZ9Op2n3It8YsOPxKxykQ6NdZYGx4Qrn2b3TXpTmJT
35V2Jy4ioDVE7IVlnrxcxKv0K4EzjOkxzFrIpweaoEBcIORvjzbv7JPqgrwDsTu5
xj9Oc8tHxxB+UM4Ts7r80yxl4NDODRy59r10WjDK9ENPS3to28xKgM3eIwKBgQCv
UkrdHQGEbAmgc9UU7gRBhQDkuV/fz8ETfCW0GQ1SUY2Vbj8bDy7Fho/NIzRwgT8G
r/UZTOEXE24rryS98HOnk6b26nW6IXPRlS+ZiTDHtgqso4qf7UJP9h1m09arsSyK
iQV5pq5BSiIQm69Ey82C28ARZS/wtIvHuVmMq5VmkQKBgQDW5LkNJeAiu066vF4d
CXmOplxVmVzQVYZeZSkgi3iaMA5AGPg5ISYfmGm/3tfq231uOKHq7lIQv0KqeCvv
jfC+uRJSjSyGGSVErzMdtK8MFayFr88trQTXjM+pCQsAGgExIMBvZfnQeRYRgS7d
BkhmzErHsu53Xtsgezo5KNSKhg==
-----END PRIVATE KEY-----
```

### Example payload for a new test user

```json
{
  "sub": "user-dave-005",
  "iss": "books-idp",
  "iat": 1796753450,
  "exp": 1828289450,
  "email": "dave@books.example.com",
  "email_verified": true,
  "roles": ["books.member"],
  "groups": ["readers"]
}
```

---

## Public key (for reference)

```
-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEApV5FWhed9aejC/uQfSPE
hHdO3Ncr/B3Oy9e+Lt2055GGa3ePmaeL7V/+kOIsctVRL8cHoZ/dvllQjHTRVhyq
XANI8/u3EyU7SR6pMfjMqbr0gVQzT9b6rq6g5pqrRqc8JZ8R1aaHxO0XQKcpiB+T
uAVswi5gmbmwMuckRj07HCwG3Kbfe8l7yJEo2naposrWPWjN6asjdIQvElUJ4blP
Ye5iKhordUdu7ciX0/dcAPXKscjTgDbsFtEl1pAkDfsGsjIdBrGTz1VH8ytjS6o7
GSLNKYybP+mscqe6p2fuWNGlUxLlHUY8Dnhi6Z2mE/tug4gBJQHvyRd+k3LYqatq
dwIDAQAB
-----END PUBLIC KEY-----
```
