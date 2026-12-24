# Klyro — Phase 1 PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)` Report

> **Environment:** PostgreSQL 16 (`postgres:16-alpine`), schema from `src/db/migrations/001_phase1_core_schema.sql`  
> **Seeded Dataset:** 50 users, 500 presentations (10 per user), 2,500 questions (5 per presentation), 10,000 options (4 per question), followed by `ANALYZE`.

---

## 1. Query 1 — Presenter Login Lookup (`AuthRepository.findByEmail`)

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, email::text AS email, password_hash, display_name, created_at, updated_at
FROM users
WHERE email = 'Presenter25@Klyro.APP';
```

### Observed Plan
```text
Seq Scan on users  (cost=0.00..1.62 rows=1 width=119) (actual time=0.032..0.050 rows=1 loops=1)
  Filter: (email = 'Presenter25@Klyro.APP'::citext)
  Rows Removed by Filter: 49
  Buffers: shared hit=1
Planning Time: 0.577 ms
Execution Time: 0.112 ms
```

### Explanation
- **`CITEXT` Case-Insensitive Match:** `'Presenter25@Klyro.APP'` matches `'presenter25@klyro.app'` without `LOWER(email)`, preserving direct compatibility with the unique B-tree index `users_email_key`.
- **Why `Seq Scan` at 50 rows:** The entire `users` table fits in **1 heap page** (`shared hit=1`). Reading 1 page sequentially is cheaper than reading an index page plus a heap page. Once `users` grows across multiple pages, the planner transitions to `Index Scan using users_email_key`.

---

## 2. Query 2 — Presenter Dashboard Listing (`PresentationsRepository.listByOwner`)

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT
  p.id, p.owner_id, p.title, p.description, p.created_at, p.updated_at,
  COUNT(q.id)::int AS question_count
FROM presentations p
LEFT JOIN questions q ON q.presentation_id = p.id
WHERE p.owner_id = (SELECT id FROM users WHERE email = 'presenter25@klyro.app')
GROUP BY p.id
ORDER BY p.updated_at DESC
LIMIT 20 OFFSET 0;
```

### Observed Plan
```text
Limit  (cost=85.74..85.77 rows=10 width=98) (actual time=0.833..0.836 rows=10 loops=1)
  Buffers: shared hit=50
  InitPlan 1 (returns $0)
    ->  Seq Scan on users  (cost=0.00..1.62 rows=1 width=16) (actual time=0.040..0.059 rows=1 loops=1)
  ->  Sort  (cost=84.12..84.14 rows=10 width=98) (actual time=0.830..0.832 rows=10 loops=1)
        Sort Key: p.updated_at DESC
        Sort Method: quicksort  Memory: 26kB
        ->  HashAggregate  (cost=83.82..83.95 rows=10 width=98) (actual time=0.803..0.807 rows=10 loops=1)
              Group Key: p.id
              ->  Hash Right Join  (cost=12.96..83.57 rows=50 width=110) (actual time=0.211..0.765 rows=50 loops=1)
                    Hash Cond: (q.presentation_id = p.id)
                    ->  Seq Scan on questions q  (cost=0.00..64.00 rows=2500 width=32) (actual time=0.006..0.273 rows=2500 loops=1)
                    ->  Hash  (cost=12.83..12.83 rows=10 width=94) (actual time=0.156..0.157 rows=10 loops=1)
                          ->  Bitmap Heap Scan on presentations p  (cost=4.35..12.83 rows=10 width=94) (actual time=0.101..0.115 rows=10 loops=1)
                                Recheck Cond: (owner_id = $0)
                                ->  Bitmap Index Scan on idx_presentations_owner_updated  (cost=0.00..4.35 rows=10 width=0) (actual time=0.095..0.095 rows=10 loops=1)
                                      Index Cond: (owner_id = $0)
Planning Time: 2.174 ms
Execution Time: 1.025 ms
```

### Explanation & Scale Note
- **`idx_presentations_owner_updated (owner_id, updated_at DESC)`** immediately isolates the 10 presentations belonging to the presenter (`0.095 ms`).
- **Why `Hash Right Join` + `Seq Scan on questions` appeared:** At 2,500 total questions (39 heap pages), Postgres opted to scan `questions` once and hash-join against the 10 matching presentations (`1.025 ms` total). As `questions` grows much larger across all tenants, paginating `presentations` first inside a CTE (`LIMIT 20 OFFSET 0`) and joining/counting via `LATERAL` keeps `question_count` strictly bound to `idx_questions_presentation` for the 20 displayed rows.

---

## 3. Query 3 — Presentation Detail with Questions & Options (`PresentationsRepository.findDetailById`)

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT
  p.id AS p_id, p.owner_id AS p_owner_id, p.title AS p_title,
  q.id AS q_id, q.position AS q_position,
  o.id AS o_id, o.position AS o_position
FROM presentations p
LEFT JOIN questions q ON q.presentation_id = p.id
LEFT JOIN options o   ON o.question_id = q.id
WHERE p.id = (SELECT id FROM presentations LIMIT 1)
ORDER BY q.position ASC NULLS LAST, o.position ASC NULLS LAST;
```

### Observed Plan
```text
Sort  (cost=118.60..118.65 rows=20 width=87) (actual time=0.292..0.295 rows=20 loops=1)
  Sort Key: q."position", o."position"
  Sort Method: quicksort  Memory: 27kB
  Buffers: shared hit=41
  ->  Nested Loop Left Join  (cost=8.91..118.14 rows=20 width=87) (actual time=0.097..0.263 rows=20 loops=1)
        ->  Nested Loop Left Join  (cost=4.59..27.35 rows=5 width=67) (actual time=0.069..0.076 rows=5 loops=1)
              ->  Index Scan using presentations_pkey on presentations p  (cost=0.27..8.29 rows=1 width=47) (actual time=0.040..0.041 rows=1 loops=1)
                    Index Cond: (id = $0)
              ->  Bitmap Heap Scan on questions q  (cost=4.32..19.01 rows=5 width=36) (actual time=0.024..0.029 rows=5 loops=1)
                    Recheck Cond: (presentation_id = $0)
                    ->  Bitmap Index Scan on idx_questions_presentation  (cost=0.00..4.32 rows=5 width=0) (actual time=0.021..0.021 rows=5 loops=1)
                          Index Cond: (presentation_id = $0)
        ->  Bitmap Heap Scan on options o  (cost=4.32..18.12 rows=4 width=36) (actual time=0.023..0.027 rows=4 loops=5)
              Recheck Cond: (question_id = q.id)
              ->  Bitmap Index Scan on idx_options_question  (cost=0.00..4.32 rows=4 width=0) (actual time=0.020..0.020 rows=4 loops=5)
                    Index Cond: (question_id = q.id)
Planning Time: 1.158 ms
Execution Time: 0.463 ms
```

### Explanation
- All three levels use exact index lookups:
  1. `presentations_pkey` finds the 1 presentation (`0.041 ms`).
  2. `idx_questions_presentation` fetches its 5 questions (`0.021 ms`).
  3. `idx_options_question` runs in a nested loop (`loops=5`) fetching 4 options per question (`0.020 ms` per loop).
  4. In-memory `quicksort` (27 kB) orders the 20 joined rows in `0.295 ms` total (`0.463 ms` execution).

---

## 4. Query 4 — Question Ownership Verification (`QuestionsRepository.findQuestionWithOwner`)

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT q.id, q.presentation_id, p.owner_id, q.type, q.prompt, q.position
FROM questions q
JOIN presentations p ON p.id = q.presentation_id
WHERE q.id = (SELECT id FROM questions LIMIT 1);
```

### Observed Plan
```text
Nested Loop  (cost=0.58..16.65 rows=1 width=86) (actual time=0.070..0.072 rows=1 loops=1)
  Buffers: shared hit=7
  ->  Index Scan using questions_pkey on questions q  (cost=0.28..8.30 rows=1 width=70) (actual time=0.052..0.052 rows=1 loops=1)
        Index Cond: (id = $0)
  ->  Index Scan using presentations_pkey on presentations p  (cost=0.27..8.29 rows=1 width=32) (actual time=0.016..0.016 rows=1 loops=1)
        Index Cond: (id = q.presentation_id)
Planning Time: 0.478 ms
Execution Time: 0.113 ms
```

### Explanation
- Executes two O(log N) primary-key `Index Scan` lookups (`questions_pkey` then `presentations_pkey`) in `0.113 ms` with only `7` shared buffer hits. This makes every authorization check (`owner_id === userId`) effectively free.
