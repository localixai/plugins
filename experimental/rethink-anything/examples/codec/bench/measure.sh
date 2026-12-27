# Packs a file, unpacks it in another process and prints the result, which must be the file itself.
#   sh bench/measure.sh <file> <command that packs> <command that unpacks>
# The score is the packed size. A codec could look tiny by hiding the file somewhere on the disk for
# its other half: on a Mac both run where nothing on the disk can be written.
set -eu
if [ -x /usr/bin/sandbox-exec ]; then
  shut() { /usr/bin/sandbox-exec -p '(version 1)(allow default)(deny file-write*)' sh -c "$1"; }
else
  shut() { sh -c "$1"; }
fi
# Through a pipe: what packs never holds the file it is packed into.
shut "$2" < "$1" | cat > "$TMPDIR/packed"
shut "$3" < "$TMPDIR/packed" | cat
echo "bytes: $(($(wc -c < "$TMPDIR/packed")))" >&2
