-- LoveMatch360 - Gate 2.1E - Consolidated RC4 candidate V2

-- UNAPPROVED: independent replay and security acceptance required.

BEGIN;

SET LOCAL lock_timeout = '5s';

DO $preflight$
BEGIN
    IF to_regclass('public.relationship_controls') IS NOT NULL THEN
        RAISE EXCEPTION 'RELATIONSHIP_CONTROLS_ALREADY_EXISTS';
    END IF;

    IF to_regprocedure(
        'public.is_match_closed_gate21e(uuid)'
    ) IS NOT NULL THEN
        RAISE EXCEPTION 'CLOSURE_STATUS_ALREADY_EXISTS';
    END IF;

    IF to_regprocedure(
        'public.close_match_gate21e(uuid)'
    ) IS NOT NULL THEN
        RAISE EXCEPTION 'TERMINAL_CLOSURE_ALREADY_EXISTS';
    END IF;

    IF to_regprocedure(
        'public.lm360_gate21e_pair_open(uuid,uuid)'
    ) IS NOT NULL THEN
        RAISE EXCEPTION 'PAIR_ACCESS_ALREADY_EXISTS';
    END IF;

    IF md5(pg_get_functiondef(
        'public.get_stanza_compatibility(uuid)'::regprocedure
    )) <> 'a5d4cae7c649857b108758c8a9c3283a'
    THEN
        RAISE EXCEPTION 'COMPATIBILITY_PREREQUISITE_MISMATCH';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_trigger
        WHERE tgrelid = 'public.likes'::regclass
          AND tgname = 'lm360_lab_reciprocal_after_like'
          AND tgenabled = 'O'
          AND NOT tgisinternal
    ) THEN
        RAISE EXCEPTION 'RECIPROCAL_TRIGGER_MISSING';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_class
        WHERE oid = 'public.messaggi'::regclass
          AND relrowsecurity
    ) THEN
        RAISE EXCEPTION 'MESSAGE_RLS_MISSING';
    END IF;
END;
$preflight$;

-- 01: unlike revocation

CREATE FUNCTION public.lm360_lab_revoke_match_after_unlike()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $body$
BEGIN
    UPDATE public.match_scores
       SET score = 0, updated_at = now()
     WHERE user_a = LEAST(OLD.user_from, OLD.user_to)
       AND user_b = GREATEST(OLD.user_from, OLD.user_to)
       AND score = 100;

    RETURN OLD;
END;
$body$;

ALTER FUNCTION public.lm360_lab_revoke_match_after_unlike()
OWNER TO postgres;

REVOKE ALL
ON FUNCTION public.lm360_lab_revoke_match_after_unlike()
FROM PUBLIC, anon, authenticated;

CREATE TRIGGER lm360_lab_revoke_after_unlike
AFTER DELETE ON public.likes
FOR EACH ROW
EXECUTE FUNCTION public.lm360_lab_revoke_match_after_unlike();

ALTER POLICY messaggi_read_participants
ON public.messaggi
USING (
    (
        mittente_id = (SELECT auth.uid())
        OR destinatario_id = (SELECT auth.uid())
    )
    AND EXISTS (
        SELECT 1
        FROM public.match_scores ms
        WHERE ms.user_a = LEAST(mittente_id, destinatario_id)
          AND ms.user_b = GREATEST(mittente_id, destinatario_id)
          AND ms.score = 100
    )
);

-- 02: terminal closure and final pair authorization

-- 1. Una chiusura terminale per coppia; nessuna colonna attuale alterata.
CREATE TABLE public.relationship_controls (
  user_a uuid NOT NULL,
  user_b uuid NOT NULL,
  closed_at timestamptz NOT NULL DEFAULT now(),
  closed_by uuid NOT NULL,
  CONSTRAINT relationship_controls_pk PRIMARY KEY (user_a, user_b),
  CONSTRAINT relationship_controls_order CHECK (user_a < user_b),
  CONSTRAINT relationship_controls_actor CHECK (closed_by IN (user_a, user_b))
);
ALTER TABLE public.relationship_controls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.relationship_controls FROM PUBLIC, anon, authenticated;
ALTER TABLE public.relationship_controls OWNER TO postgres;
-- Nessuna policy per accesso diretto client. RLS attiva.

-- 2. Predicato RLS: ammette solo partecipanti della coppia e match attivo non chiuso.
CREATE OR REPLACE FUNCTION public.lm360_gate21e_pair_open(p_a uuid, p_b uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT COALESCE((auth.uid() IS NOT NULL
    AND auth.uid() IN (p_a,p_b)
    AND p_a IS NOT NULL AND p_b IS NOT NULL AND p_a <> p_b
    AND EXISTS (
      SELECT 1 FROM public.profili p
      WHERE p.id = p_a
        AND p.status_account = 'attivo'
    )
    AND EXISTS (
      SELECT 1 FROM public.profili p
      WHERE p.id = p_b
        AND p.status_account = 'attivo'
    )
    AND EXISTS (
      SELECT 1 FROM public.match_scores ms
      WHERE ms.user_a = LEAST(p_a,p_b) AND ms.user_b = GREATEST(p_a,p_b)
        AND ms.score = 100
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.relationship_controls rc
      WHERE rc.user_a = LEAST(p_a,p_b) AND rc.user_b = GREATEST(p_a,p_b)
    )), false);
$function$;
ALTER FUNCTION public.lm360_gate21e_pair_open(uuid,uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.lm360_gate21e_pair_open(uuid,uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lm360_gate21e_pair_open(uuid,uuid) TO authenticated;

-- 3. RPC atomica di chiusura. Il lock su match_scores e' lo stesso usato
-- da send_stanza_message, per impedire invii committati dopo la conferma.
CREATE FUNCTION public.close_match_gate21e(target_user_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE
  v_actor uuid := auth.uid();
  v_a uuid;
  v_b uuid;
  v_score integer;
BEGIN
  IF v_actor IS NULL OR target_user_id IS NULL OR target_user_id = v_actor THEN
    RETURN false;
  END IF;
  v_a := LEAST(v_actor,target_user_id);
  v_b := GREATEST(v_actor,target_user_id);
  SELECT ms.score INTO v_score FROM public.match_scores ms
    WHERE ms.user_a = v_a AND ms.user_b = v_b FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM public.relationship_controls rc
             WHERE rc.user_a = v_a AND rc.user_b = v_b) THEN
    RETURN true;  -- retry idempotente per la coppia gia' chiusa
  END IF;
  IF v_score IS DISTINCT FROM 100 THEN RETURN false; END IF;
  INSERT INTO public.relationship_controls (user_a,user_b,closed_by)
    VALUES (v_a,v_b,v_actor);
  UPDATE public.match_scores ms SET score = 0, updated_at = now()
    WHERE ms.user_a = v_a AND ms.user_b = v_b AND ms.score = 100;
  IF NOT FOUND THEN RAISE EXCEPTION 'GATE21E_UPDATE_FAILED'; END IF;
  RETURN true;
END;
$fn$;
ALTER FUNCTION public.close_match_gate21e(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.close_match_gate21e(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.close_match_gate21e(uuid) TO authenticated;

-- 4. BEFORE INSERT su likes: verifica ownership, lock canonico e veto
-- per chiusura. Il controllo e' nella stessa transazione del nuovo like.
CREATE FUNCTION public.lm360_gate21e_guard_closed_like()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_a uuid; v_b uuid;
BEGIN
  IF auth.uid() IS NULL OR NEW.user_id IS DISTINCT FROM auth.uid()
     OR NEW.user_from IS DISTINCT FROM NEW.user_id
     OR NEW.user_to IS NULL OR NEW.user_to = NEW.user_id THEN
    RAISE EXCEPTION 'LIKE_OWNER_MISMATCH';
  END IF;
  v_a := LEAST(NEW.user_id, NEW.user_to);
  v_b := GREATEST(NEW.user_id, NEW.user_to);
  PERFORM 1 FROM public.match_scores ms
    WHERE ms.user_a = v_a AND ms.user_b = v_b FOR UPDATE;
  IF EXISTS (SELECT 1 FROM public.relationship_controls rc
             WHERE rc.user_a = v_a AND rc.user_b = v_b) THEN
    RAISE EXCEPTION 'RELATIONSHIP_CLOSED';
  END IF;
  RETURN NEW;
END;
$fn$;
ALTER FUNCTION public.lm360_gate21e_guard_closed_like() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.lm360_gate21e_guard_closed_like()
  FROM PUBLIC, anon, authenticated;
CREATE TRIGGER lm360_gate21e_guard_before_like BEFORE INSERT ON public.likes
FOR EACH ROW EXECUTE FUNCTION public.lm360_gate21e_guard_closed_like();

-- 5. Protegge anche il trigger AFTER INSERT gia' esistente.
-- Preserva il comportamento baseline: su reciproco => score=100.
CREATE OR REPLACE FUNCTION public.lm360_lab_match_after_like()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_a uuid; v_b uuid;
BEGIN
  IF auth.uid() IS NULL OR NEW.user_id IS DISTINCT FROM auth.uid()
     OR NEW.user_from IS DISTINCT FROM NEW.user_id THEN
    RAISE EXCEPTION 'LIKE_OWNER_MISMATCH';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.likes l
                 WHERE l.user_id = NEW.user_to AND l.user_to = NEW.user_id) THEN
    RETURN NEW;
  END IF;
  v_a := LEAST(NEW.user_id, NEW.user_to);
  v_b := GREATEST(NEW.user_id, NEW.user_to);
  PERFORM 1 FROM public.match_scores ms
    WHERE ms.user_a = v_a AND ms.user_b = v_b FOR UPDATE;
  IF EXISTS (SELECT 1 FROM public.relationship_controls rc
             WHERE rc.user_a = v_a AND rc.user_b = v_b) THEN
    RAISE EXCEPTION 'RELATIONSHIP_CLOSED';
  END IF;
  INSERT INTO public.match_scores (user_a,user_b,score,matched_at)
    VALUES (v_a,v_b,100,now())
  ON CONFLICT (user_a,user_b) DO UPDATE
    SET score = 100,
        matched_at = COALESCE(public.match_scores.matched_at,now()),
        updated_at = now();
  RETURN NEW;
END;
$fn$;

-- 6. can_open_stanza: mantiene controllo compatibilita' + score.
CREATE OR REPLACE FUNCTION public.can_open_stanza(target_user_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_compatible boolean := false;
  v_reciprocal boolean := false;
  v_a uuid;
  v_b uuid;
BEGIN
  IF auth.uid() IS NULL OR target_user_id IS NULL
     OR target_user_id = auth.uid() THEN RETURN false; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profili
    WHERE id = auth.uid()
      AND status_account = 'attivo'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.profili
    WHERE id = target_user_id
      AND status_account = 'attivo'
  ) THEN
    RETURN false;
  END IF;

  v_a := LEAST(auth.uid(),target_user_id);
  v_b := GREATEST(auth.uid(),target_user_id);
  IF EXISTS (SELECT 1 FROM public.relationship_controls rc
             WHERE rc.user_a = v_a AND rc.user_b = v_b) THEN
    RETURN false;
  END IF;
  SELECT COALESCE(result.opens,false) INTO v_compatible
    FROM public.get_stanza_compatibility(target_user_id) result LIMIT 1;
  SELECT EXISTS (SELECT 1 FROM public.match_scores
                 WHERE user_a = v_a AND user_b = v_b AND score = 100)
    INTO v_reciprocal;
  RETURN COALESCE(v_compatible,false) AND COALESCE(v_reciprocal,false);
END;
$function$;

-- send_stanza_message is finalized below with RC4 profile row locks.

-- 7. RLS lettura e aggiornamento chat: controlla anche terminalita'.
ALTER POLICY messaggi_read_participants ON public.messaggi USING (
  (mittente_id = (SELECT auth.uid()) OR destinatario_id = (SELECT auth.uid()))
  AND public.lm360_gate21e_pair_open(mittente_id,destinatario_id)
);
ALTER POLICY messaggi_update_read_receiver ON public.messaggi
USING (
  destinatario_id = (SELECT auth.uid())
  AND public.lm360_gate21e_pair_open(mittente_id,destinatario_id)
)
WITH CHECK (
  destinatario_id = (SELECT auth.uid())
  AND public.lm360_gate21e_pair_open(mittente_id,destinatario_id)
);

-- 03: final RC4 message sending

CREATE OR REPLACE FUNCTION public.send_stanza_message(target_user_id uuid, message_content text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  -- Gate 2.1: blocco transazionale del match prima dell'invio.
  if auth.uid() is null or target_user_id is null or target_user_id = auth.uid() then
    return false;
  end if;

  perform 1
    from public.match_scores ms
   where ms.user_a = least(auth.uid(), target_user_id)
     and ms.user_b = greatest(auth.uid(), target_user_id)
     and ms.score = 100
   for update;

  if not found then
    return false;
  end if;

  -- Serialize message authorization with account suspension.
  perform p.id
    from public.profili p
   where p.id in (auth.uid(), target_user_id)
   order by p.id
   for share;

  if public.can_open_stanza(target_user_id) is distinct from true
    or nullif(btrim(message_content), '') is null
    or char_length(btrim(message_content)) > 2000 then
    return false;
  end if;

  insert into public.messaggi (mittente_id, destinatario_id, testo, letto)
  values (auth.uid(), target_user_id, btrim(message_content), false);
  return true;
end;
$function$;

-- 04: closure status

-- Gate 2.1E - Sola lettura dello stato definitivo del match.
-- Accesso ristretto alla coppia del chiamante autenticato.
-- Non espone autore, data o cronologia della chiusura.

CREATE FUNCTION public.is_match_closed_gate21e(
    target_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
    SELECT CASE
        WHEN auth.uid() IS NULL
          OR target_user_id IS NULL
          OR auth.uid() = target_user_id
        THEN false
        ELSE EXISTS (
            SELECT 1
            FROM public.relationship_controls AS rc
            WHERE rc.user_a = LEAST(auth.uid(), target_user_id)
              AND rc.user_b = GREATEST(auth.uid(), target_user_id)
              AND rc.closed_at IS NOT NULL
        )
    END;
$function$;

REVOKE ALL
ON FUNCTION public.is_match_closed_gate21e(uuid)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.is_match_closed_gate21e(uuid)
TO authenticated;

-- 05: realtime contract

DO $verify$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname = 'messaggi'
          AND c.relrowsecurity
    ) THEN
        RAISE EXCEPTION 'MESSAGGI_RLS_MISSING';
    END IF;

    IF NOT has_table_privilege(
        'authenticated', 'public.messaggi', 'SELECT'
    ) OR has_table_privilege(
        'anon', 'public.messaggi', 'SELECT'
    ) THEN
        RAISE EXCEPTION 'MESSAGGI_GRANTS_UNSAFE';
    END IF;

    IF (
        SELECT count(*)
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'messaggi'
          AND cmd IN ('SELECT', 'ALL')
    ) <> 1 OR NOT EXISTS (
        SELECT 1
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'messaggi'
          AND policyname = 'messaggi_read_participants'
          AND cmd = 'SELECT'
          AND roles = ARRAY['authenticated']::name[]
          AND qual LIKE '%auth.uid()%'
          AND qual LIKE '%mittente_id%'
          AND qual LIKE '%destinatario_id%'
          AND qual LIKE '%lm360_gate21e_pair_open%'
    ) THEN
        RAISE EXCEPTION 'MESSAGGI_POLICY_UNEXPECTED';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_publication
        WHERE pubname = 'supabase_realtime'
          AND NOT puballtables
    ) THEN
        RAISE EXCEPTION 'REALTIME_PUBLICATION_UNSAFE';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'messaggi'
    ) THEN
        ALTER PUBLICATION supabase_realtime
        ADD TABLE public.messaggi;
    END IF;
END;
$verify$;

-- 06: explicit privileges

-- Explicit function access contract.

REVOKE ALL ON FUNCTION
    public.can_open_stanza(uuid),
    public.send_stanza_message(uuid,text),
    public.lm360_gate21e_pair_open(uuid,uuid),
    public.close_match_gate21e(uuid)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION
    public.can_open_stanza(uuid),
    public.send_stanza_message(uuid,text),
    public.lm360_gate21e_pair_open(uuid,uuid),
    public.close_match_gate21e(uuid)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION
    public.lm360_lab_revoke_match_after_unlike(),
    public.lm360_gate21e_guard_closed_like(),
    public.lm360_lab_match_after_like()
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION
    public.lm360_lab_revoke_match_after_unlike(),
    public.lm360_gate21e_guard_closed_like(),
    public.lm360_lab_match_after_like()
TO service_role;

REVOKE ALL ON TABLE public.relationship_controls
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE public.relationship_controls
TO service_role;

REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN
ON TABLE public.stanze_360
FROM authenticated RESTRICT;

-- Explicit administrative CRUD contract.
-- Do not depend on platform default privileges.

GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE
    public.likes,
    public.match_scores,
    public.messaggi,
    public.profili,
    public.profili_foto,
    public.stanze_360
TO service_role;

GRANT EXECUTE
ON FUNCTION public.get_stanza_compatibility(uuid)
TO service_role;

-- 07: final security contract

DO $verify$
DECLARE
    signature text;
BEGIN
    IF md5(pg_get_functiondef(
        'public.send_stanza_message(uuid,text)'::regprocedure
    )) <> 'bfc2cd03ce4c6002013c01bb707cf596'
    OR md5(pg_get_functiondef(
        'public.can_open_stanza(uuid)'::regprocedure
    )) <> '04698f58a765102ff7382be144d6f180'
    OR md5(pg_get_functiondef(
        'public.lm360_gate21e_pair_open(uuid,uuid)'::regprocedure
    )) <> '6254951258c40170078e68a981fe1d5c'
    OR md5(pg_get_functiondef(
        'public.get_stanza_compatibility(uuid)'::regprocedure
    )) <> 'a5d4cae7c649857b108758c8a9c3283a'
    THEN
        RAISE EXCEPTION 'FINAL_RC4_DEFINITION_MISMATCH';
    END IF;

    FOREACH signature IN ARRAY ARRAY[
        'public.can_open_stanza(uuid)',
        'public.send_stanza_message(uuid,text)',
        'public.lm360_gate21e_pair_open(uuid,uuid)',
        'public.close_match_gate21e(uuid)',
        'public.is_match_closed_gate21e(uuid)'
    ]
    LOOP
        IF has_function_privilege(
            'anon',signature,'EXECUTE'
        ) OR NOT has_function_privilege(
            'authenticated',signature,'EXECUTE'
        ) THEN
            RAISE EXCEPTION 'FINAL_RPC_ACL_MISMATCH';
        END IF;
    END LOOP;

    FOREACH signature IN ARRAY ARRAY[
        'public.lm360_lab_match_after_like()',
        'public.lm360_lab_revoke_match_after_unlike()',
        'public.lm360_gate21e_guard_closed_like()'
    ]
    LOOP
        IF has_function_privilege(
            'anon',signature,'EXECUTE'
        ) OR has_function_privilege(
            'authenticated',signature,'EXECUTE'
        ) THEN
            RAISE EXCEPTION 'TRIGGER_FUNCTION_ACL_UNSAFE';
        END IF;
    END LOOP;

    IF has_any_column_privilege(
        'authenticated','public.relationship_controls','SELECT'
    ) OR has_any_column_privilege(
        'authenticated','public.relationship_controls','INSERT'
    ) OR has_any_column_privilege(
        'authenticated','public.relationship_controls','UPDATE'
    ) OR has_table_privilege(
        'authenticated','public.relationship_controls','DELETE'
    ) OR has_table_privilege(
        'authenticated','public.relationship_controls','TRUNCATE'
    ) OR has_any_column_privilege(
        'anon','public.relationship_controls','SELECT'
    ) THEN
        RAISE EXCEPTION 'CLOSURE_TABLE_ACL_UNSAFE';
    END IF;

    IF has_function_privilege(
        'service_role',
        'public.is_match_closed_gate21e(uuid)',
        'EXECUTE'
    ) THEN
        RAISE EXCEPTION 'CLOSURE_STATUS_ACL_MISMATCH';
    END IF;

    IF has_table_privilege(
        'authenticated','public.stanze_360','TRUNCATE'
    ) OR has_table_privilege(
        'authenticated','public.stanze_360','TRIGGER'
    ) OR has_any_column_privilege(
        'authenticated','public.stanze_360','REFERENCES'
    ) THEN
        RAISE EXCEPTION 'EXCESSIVE_STANZE_PRIVILEGES';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        CROSS JOIN unnest(ARRAY[
            'anon','authenticated'
        ]) r(role_name)
        CROSS JOIN unnest(ARRAY[
            'TRUNCATE','TRIGGER','REFERENCES','MAINTAIN'
        ]) p(privilege_name)
        WHERE n.nspname = 'public'
          AND c.relname IN (
              'likes','match_scores','messaggi',
              'profili','profili_foto','stanze_360',
              'relationship_controls'
          )
          AND has_table_privilege(
              r.role_name,c.oid,p.privilege_name
          )
    ) THEN
        RAISE EXCEPTION 'CLIENT_NON_CRUD_PRIVILEGE_PRESENT';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        CROSS JOIN unnest(ARRAY[
            'SELECT','INSERT','UPDATE','DELETE'
        ]) p(privilege_name)
        WHERE n.nspname = 'public'
          AND c.relname IN (
              'likes','match_scores','messaggi',
              'profili','profili_foto','stanze_360',
              'relationship_controls'
          )
          AND NOT has_table_privilege(
              'service_role',c.oid,p.privilege_name
          )
    ) THEN
        RAISE EXCEPTION 'ADMINISTRATIVE_CRUD_MISSING';
    END IF;

    IF NOT has_function_privilege(
        'service_role',
        'public.get_stanza_compatibility(uuid)',
        'EXECUTE'
    ) THEN
        RAISE EXCEPTION 'COMPATIBILITY_ADMIN_EXECUTE_MISSING';
    END IF;

    IF has_column_privilege(
        'authenticated','public.profili','status_account','UPDATE'
    ) OR has_column_privilege(
        'authenticated','public.profili','status_account','INSERT'
    ) OR has_any_column_privilege(
        'authenticated','public.messaggi','INSERT'
    ) THEN
        RAISE EXCEPTION 'SENSITIVE_WRITE_PRIVILEGE_UNSAFE';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_class
        WHERE oid = 'public.relationship_controls'::regclass
          AND relrowsecurity
    ) THEN
        RAISE EXCEPTION 'CLOSURE_RLS_DISABLED';
    END IF;
END;
$verify$;

COMMIT;

