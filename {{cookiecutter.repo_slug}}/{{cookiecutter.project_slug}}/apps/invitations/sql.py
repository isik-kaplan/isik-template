"""What a constraint can't say: how a row may be born, whether it may go, and what a use may find.

Every name comes from `apps.common.db`; `build` gets the migration-state model.
"""

from apps.common.db import model_db_column, model_db_name


REDEMPTION_DECLARE = [("used", "integer"), ("allowed", "integer"), ("deadline", "timestamptz"), ("revoked", "boolean")]


def refuse_a_malformed_new_invitation(model):
    """Born pending and with an issuer. Not a check constraint: deleting the issuer nulls the column later."""
    status = model_db_column(model, "status")
    issued_by = model_db_column(model, "issued_by")
    return f"""
        IF NEW.{status} <> 'pending' THEN
            RAISE EXCEPTION 'An invitation is created pending, not %.', NEW.{status};
        END IF;
        IF NEW.{issued_by} IS NULL THEN
            RAISE EXCEPTION 'An invitation is created with an issuer.';
        END IF;
        RETURN NEW;
    """


def refuse_deleting_an_answered_invitation(model):
    """Withdrawing is for an unanswered one; an answer is the record of who said yes or no."""
    status = model_db_column(model, "status")
    return f"""
        IF OLD.{status} <> 'pending' THEN
            RAISE EXCEPTION 'An invitation already % cannot be deleted.', OLD.{status};
        END IF;
        RETURN OLD;
    """


def refuse_a_join_link_without_an_issuer(model):
    issued_by = model_db_column(model, "issued_by")
    return f"""
        IF NEW.{issued_by} IS NULL THEN
            RAISE EXCEPTION 'A join link is created with an issuer.';
        END IF;
        RETURN NEW;
    """


def refuse_deleting_a_used_join_link(model):
    """Says to a raw DELETE what PROTECT says to the ORM: revoke it instead."""
    from apps.invitations.models import PublicInvitationRedemption

    redemptions = model_db_name(PublicInvitationRedemption)
    link = model_db_column(PublicInvitationRedemption, "invitation")
    pk = model_db_column(model, "id")
    return f"""
        IF EXISTS (SELECT 1 FROM {redemptions} WHERE {link} = OLD.{pk}) THEN
            RAISE EXCEPTION 'A join link somebody signed up through cannot be deleted; revoke it instead.';
        END IF;
        RETURN OLD;
    """


def refuse_unrevoking_a_join_link(model):
    revoked = model_db_column(model, "is_revoked")
    return f"""
        IF OLD.{revoked} AND NOT NEW.{revoked} THEN
            RAISE EXCEPTION 'A revoked join link stays revoked; make a new one instead.';
        END IF;
        RETURN NEW;
    """


def refuse_an_expiry_in_the_past(model):
    """Only when it moves, so editing a link that lapsed last week still saves. Revoking is how to shut it now."""
    expires_at = model_db_column(model, "expires_at")
    return f"""
        IF NEW.{expires_at} IS NOT NULL
            AND (TG_OP = 'INSERT' OR NEW.{expires_at} IS DISTINCT FROM OLD.{expires_at})
            AND NEW.{expires_at} <= NOW() THEN
            RAISE EXCEPTION 'An expiry is set in the future; revoke the link to shut it now.';
        END IF;
        RETURN NEW;
    """


def refuse_a_use_of_a_shut_join_link(model):
    """Under a lock on the link, so two people arriving together can't both take its last use."""
    from apps.invitations.models import PublicInvitation

    links = model_db_name(PublicInvitation)
    pk = model_db_column(PublicInvitation, "id")
    max_uses = model_db_column(PublicInvitation, "max_uses")
    expires_at = model_db_column(PublicInvitation, "expires_at")
    is_revoked = model_db_column(PublicInvitation, "is_revoked")
    redemptions = model_db_name(model)
    link = model_db_column(model, "invitation")
    return f"""
        SELECT {max_uses}, {expires_at}, {is_revoked} INTO allowed, deadline, revoked
        FROM {links} WHERE {pk} = NEW.{link} FOR UPDATE;
        IF revoked OR (deadline IS NOT NULL AND deadline <= NOW()) THEN
            RAISE EXCEPTION 'This join link is no longer open.';
        END IF;
        IF allowed IS NOT NULL THEN
            SELECT COUNT(*) INTO used FROM {redemptions} WHERE {link} = NEW.{link};
            IF used >= allowed THEN
                RAISE EXCEPTION 'This join link has been used % of % times.', used, allowed;
            END IF;
        END IF;
        RETURN NEW;
    """
