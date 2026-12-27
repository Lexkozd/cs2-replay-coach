import ssl

_SSL_CONTEXT: ssl.SSLContext | None = None


def get_system_ssl_context() -> ssl.SSLContext:
    """Build an SSLContext augmented with the Windows OS certificate store when available."""
    global _SSL_CONTEXT
    if _SSL_CONTEXT is not None:
        return _SSL_CONTEXT

    ctx = ssl.create_default_context()
    try:
        if hasattr(ssl, "enum_certificates"):
            for store_name in ("ROOT", "CA"):
                for cert_bytes, encoding, _ in ssl.enum_certificates(store_name):
                    if encoding == "x509_asn":
                        try:
                            ctx.load_verify_locations(cadata=ssl.DER_cert_to_PEM_cert(cert_bytes))
                        except Exception:
                            pass
    except Exception:
        pass

    _SSL_CONTEXT = ctx
    return ctx
