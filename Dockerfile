FROM bitnamilegacy/moodle:5.0.1

USER root

# Python is only needed by the legacy local_sequencealign plugin (course paper 1).
RUN install_packages python3 && \
    ln -sf /usr/bin/python3 /usr/bin/python

# Legacy plugin from course paper 1 (kept for comparison).
COPY --chown=1001:0 legacy/local/sequencealign /opt/bitnami/moodle/local/sequencealign

# BioLab host activity plugin.
COPY --chown=1001:0 moodle/mod/biolab /opt/bitnami/moodle/mod/biolab

USER 1001
