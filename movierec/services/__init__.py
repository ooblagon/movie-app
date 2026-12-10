"""All database access. Every function takes `conn` first and returns plain dicts/lists in the API's shapes.
Every SQL value is a %s parameter; tables, views and procedures are defined in db/."""


class ServiceError(Exception):
    """An error the API turns into an HTTP response with this status and the message as `detail`."""
    status = 400


class Unauthorized(ServiceError):
    """No valid login: a wrong password, or a missing, unknown or expired token."""
    status = 401


class Forbidden(ServiceError):
    """Logged in, but asking for another user's data."""
    status = 403


class NotFound(ServiceError):
    """A user, movie, genre or country doesn't exist."""
    status = 404


class Conflict(ServiceError):
    """E.g. a username that's already taken."""
    status = 409
