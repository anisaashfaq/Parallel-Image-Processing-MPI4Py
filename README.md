# Parallel Image Processing Using Python and MPI4Py

## Setup

```
pip install -r requirements.txt
```

## Web app

```
python app.py
```

Open http://127.0.0.1:5000

## Command line

```
python sequential.py sample_images/badshahi_mosque.jpg --filter blur
mpiexec -n 4 python parallel.py sample_images/badshahi_mosque.jpg --filter blur
python benchmark.py sample_images/badshahi_mosque.jpg --filter grayscale
```

Filters: `grayscale`, `brightness`, `blur`, `sharpen`, `edge`
