// 苍澜峡谷场景工厂（THREE/GLTFLoader 由调用方注入；第三方许可见 THIRD-PARTY-NOTICES.md）
function makeUtilsCache(T) {
const {mergeGeometries} = (() => {
const {
	BufferAttribute,
	BufferGeometry,
	Float32BufferAttribute,
	InstancedBufferAttribute,
	InterleavedBuffer,
	InterleavedBufferAttribute,
	MathUtils,
	TriangleFanDrawMode,
	TriangleStripDrawMode,
	TrianglesDrawMode,
	Vector3,
} = T;

/**
 * @module BufferGeometryUtils
 * @three_import import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
 */

/**
 * Computes vertex tangents using the MikkTSpace algorithm. MikkTSpace generates the same tangents consistently,
 * and is used in most modelling tools and normal map bakers. Use MikkTSpace for materials with normal maps,
 * because inconsistent tangents may lead to subtle visual issues in the normal map, particularly around mirrored
 * UV seams.
 *
 * In comparison to this method, {@link BufferGeometry#computeTangents} (a custom algorithm) generates tangents that
 * probably will not match the tangents in other software. The custom algorithm is sufficient for general use with a
 * custom material, and may be faster than MikkTSpace.
 *
 * Returns the original BufferGeometry. Indexed geometries will be de-indexed. Requires position, normal, and uv attributes.
 * Tangents are stored like the normals: normalized Int8 or Int16 when the normals are, Float32 otherwise.
 *
 * @param {BufferGeometry} geometry - The geometry to compute tangents for.
 * @param {Object} MikkTSpace - Instance of `examples/jsm/libs/mikktspace.module.js`, or `mikktspace` npm package.
 * The bundled JavaScript implementation is ready immediately. Await `MikkTSpace.ready` before using a WebAssembly implementation.
 * @param {boolean} [negateSign=true] - Whether to negate the sign component (.w) of each tangent.
 * Required for normal map conventions in some formats, including glTF.
 * @return {BufferGeometry} The updated geometry.
 */
function computeMikkTSpaceTangents( geometry, MikkTSpace, negateSign = true ) {

	if ( ! MikkTSpace || ! MikkTSpace.isReady ) {

		throw new Error( 'THREE.BufferGeometryUtils: Initialized MikkTSpace library required.' );

	}

	if ( ! geometry.hasAttribute( 'position' ) || ! geometry.hasAttribute( 'normal' ) || ! geometry.hasAttribute( 'uv' ) ) {

		throw new Error( 'THREE.BufferGeometryUtils: Tangents require "position", "normal", and "uv" attributes.' );

	}

	function getAttributeArray( attribute ) {

		if ( attribute.normalized || attribute.isInterleavedBufferAttribute ) {

			const dstArray = new Float32Array( attribute.count * attribute.itemSize );

			for ( let i = 0, j = 0; i < attribute.count; i ++ ) {

				dstArray[ j ++ ] = attribute.getX( i );
				dstArray[ j ++ ] = attribute.getY( i );

				if ( attribute.itemSize > 2 ) {

					dstArray[ j ++ ] = attribute.getZ( i );

				}

			}

			return dstArray;

		}

		if ( attribute.array instanceof Float32Array ) {

			return attribute.array;

		}

		return new Float32Array( attribute.array );

	}

	// MikkTSpace algorithm requires non-indexed input.

	const _geometry = geometry.index ? geometry.toNonIndexed() : geometry;

	// Compute vertex tangents.

	const tangents = MikkTSpace.generateTangents(

		getAttributeArray( _geometry.attributes.position ),
		getAttributeArray( _geometry.attributes.normal ),
		getAttributeArray( _geometry.attributes.uv )

	);

	// Texture coordinate convention of glTF differs from the apparent
	// default of the MikkTSpace library; .w component must be flipped.

	if ( negateSign ) {

		for ( let i = 3; i < tangents.length; i += 4 ) {

			tangents[ i ] *= - 1;

		}

	}

	//

	// Quantized normals get tangents of the same precision.

	const normal = _geometry.attributes.normal;
	const normalArray = normal.array;

	if ( normal.normalized && ( normalArray instanceof Int8Array || normalArray instanceof Int16Array ) ) {

		const quantized = new normalArray.constructor( tangents.length );

		for ( let i = 0; i < tangents.length; i ++ ) {

			quantized[ i ] = MathUtils.normalize( tangents[ i ], quantized );

		}

		_geometry.setAttribute( 'tangent', new BufferAttribute( quantized, 4, true ) );

	} else {

		_geometry.setAttribute( 'tangent', new BufferAttribute( tangents, 4 ) );

	}

	if ( geometry !== _geometry ) {

		geometry.copy( _geometry );

	}

	return geometry;

}

/**
 * Merges a set of geometries into a single instance. All geometries must have compatible attributes.
 *
 * @param {Array<BufferGeometry>} geometries - The geometries to merge.
 * @param {boolean} [useGroups=false] - Whether to use groups or not.
 * @return {?BufferGeometry} The merged geometry. Returns `null` if the merge does not succeed.
 */
function mergeGeometries( geometries, useGroups = false ) {

	const isIndexed = geometries[ 0 ].index !== null;

	const attributesUsed = new Set( Object.keys( geometries[ 0 ].attributes ) );
	const morphAttributesUsed = new Set( Object.keys( geometries[ 0 ].morphAttributes ) );

	const attributes = {};
	const morphAttributes = {};

	const morphTargetsRelative = geometries[ 0 ].morphTargetsRelative;

	const mergedGeometry = new BufferGeometry();
	mergedGeometry.morphTargetsRelative = morphTargetsRelative;

	let offset = 0;

	for ( let i = 0; i < geometries.length; ++ i ) {

		const geometry = geometries[ i ];
		let attributesCount = 0;
		let morphAttributesCount = 0;

		// ensure that all geometries are indexed, or none

		if ( isIndexed !== ( geometry.index !== null ) ) {

			console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed with geometry at index ' + i + '. All geometries must have compatible attributes; make sure index attribute exists among all geometries, or in none of them.' );
			return null;

		}

		// gather attributes, exit early if they're different

		for ( const name in geometry.attributes ) {

			if ( ! attributesUsed.has( name ) ) {

				console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed with geometry at index ' + i + '. All geometries must have compatible attributes; make sure "' + name + '" attribute exists among all geometries, or in none of them.' );
				return null;

			}

			if ( attributes[ name ] === undefined ) attributes[ name ] = [];

			attributes[ name ].push( geometry.attributes[ name ] );

			attributesCount ++;

		}

		// ensure geometries have the same number of attributes

		if ( attributesCount !== attributesUsed.size ) {

			console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed with geometry at index ' + i + '. Make sure all geometries have the same number of attributes.' );
			return null;

		}

		// gather morph attributes, exit early if they're different

		if ( morphTargetsRelative !== geometry.morphTargetsRelative ) {

			console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed with geometry at index ' + i + '. .morphTargetsRelative must be consistent throughout all geometries.' );
			return null;

		}

		for ( const name in geometry.morphAttributes ) {

			if ( ! morphAttributesUsed.has( name ) ) {

				console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed with geometry at index ' + i + '.  .morphAttributes must be consistent throughout all geometries.' );
				return null;

			}

			if ( geometry.morphAttributes[ name ].length !== geometries[ 0 ].morphAttributes[ name ].length ) {

				console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed with geometry at index ' + i + '. All geometries must have the same number of morph targets for the "' + name + '" morph attribute.' );
				return null;

			}

			if ( morphAttributes[ name ] === undefined ) morphAttributes[ name ] = [];

			morphAttributes[ name ].push( geometry.morphAttributes[ name ] );

			morphAttributesCount ++;

		}

		// ensure geometries have the same number of morph attributes

		if ( morphAttributesCount !== morphAttributesUsed.size ) {

			console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed with geometry at index ' + i + '. Make sure all geometries have the same number of morph attributes.' );
			return null;

		}

		if ( useGroups ) {

			let count;

			if ( isIndexed ) {

				count = geometry.index.count;

			} else if ( geometry.attributes.position !== undefined ) {

				count = geometry.attributes.position.count;

			} else {

				console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed with geometry at index ' + i + '. The geometry must have either an index or a position attribute' );
				return null;

			}

			mergedGeometry.addGroup( offset, count, i );

			offset += count;

		}

	}

	// merge indices

	if ( isIndexed ) {

		let indexOffset = 0;
		const mergedIndex = [];

		for ( let i = 0; i < geometries.length; ++ i ) {

			const index = geometries[ i ].index;

			for ( let j = 0; j < index.count; ++ j ) {

				mergedIndex.push( index.getX( j ) + indexOffset );

			}

			indexOffset += geometries[ i ].attributes.position.count;

		}

		mergedGeometry.setIndex( mergedIndex );

	}

	// merge attributes

	for ( const name in attributes ) {

		const mergedAttribute = mergeAttributes( attributes[ name ] );

		if ( ! mergedAttribute ) {

			console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed while trying to merge the ' + name + ' attribute.' );
			return null;

		}

		mergedGeometry.setAttribute( name, mergedAttribute );

	}

	// merge morph attributes

	for ( const name in morphAttributes ) {

		const numMorphTargets = morphAttributes[ name ][ 0 ].length;
		if ( numMorphTargets === 0 ) continue;

		mergedGeometry.morphAttributes = mergedGeometry.morphAttributes || {};
		mergedGeometry.morphAttributes[ name ] = [];

		for ( let i = 0; i < numMorphTargets; ++ i ) {

			const morphAttributesToMerge = [];

			for ( let j = 0; j < morphAttributes[ name ].length; ++ j ) {

				morphAttributesToMerge.push( morphAttributes[ name ][ j ][ i ] );

			}

			const mergedMorphAttribute = mergeAttributes( morphAttributesToMerge );

			if ( ! mergedMorphAttribute ) {

				console.error( 'THREE.BufferGeometryUtils: .U.mergeGeometries() failed while trying to merge the ' + name + ' morphAttribute.' );
				return null;

			}

			mergedGeometry.morphAttributes[ name ].push( mergedMorphAttribute );

		}

	}

	return mergedGeometry;

}

/**
 * Merges a set of attributes into a single instance. All attributes must have compatible properties and types.
 * Instances of {@link InterleavedBufferAttribute} are not supported.
 *
 * @param {Array<BufferAttribute>} attributes - The attributes to merge.
 * @return {?BufferAttribute} The merged attribute. Returns `null` if the merge does not succeed.
 */
function mergeAttributes( attributes ) {

	let TypedArray;
	let itemSize;
	let normalized;
	let gpuType = - 1;
	let arrayLength = 0;

	for ( let i = 0; i < attributes.length; ++ i ) {

		const attribute = attributes[ i ];

		if ( TypedArray === undefined ) TypedArray = attribute.array.constructor;
		if ( TypedArray !== attribute.array.constructor ) {

			console.error( 'THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.array must be of consistent array types across matching attributes.' );
			return null;

		}

		if ( itemSize === undefined ) itemSize = attribute.itemSize;
		if ( itemSize !== attribute.itemSize ) {

			console.error( 'THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.itemSize must be consistent across matching attributes.' );
			return null;

		}

		if ( normalized === undefined ) normalized = attribute.normalized;
		if ( normalized !== attribute.normalized ) {

			console.error( 'THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.normalized must be consistent across matching attributes.' );
			return null;

		}

		if ( gpuType === - 1 ) gpuType = attribute.gpuType;
		if ( gpuType !== attribute.gpuType ) {

			console.error( 'THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.gpuType must be consistent across matching attributes.' );
			return null;

		}

		arrayLength += attribute.count * itemSize;

	}

	const array = new TypedArray( arrayLength );
	const result = new BufferAttribute( array, itemSize, normalized );
	let offset = 0;

	for ( let i = 0; i < attributes.length; ++ i ) {

		const attribute = attributes[ i ];
		if ( attribute.isInterleavedBufferAttribute ) {

			const tupleOffset = offset / itemSize;
			for ( let j = 0, l = attribute.count; j < l; j ++ ) {

				for ( let c = 0; c < itemSize; c ++ ) {

					const value = attribute.getComponent( j, c );
					result.setComponent( j + tupleOffset, c, value );

				}

			}

		} else {

			array.set( attribute.array, offset );

		}

		offset += attribute.count * itemSize;

	}

	if ( gpuType !== undefined ) {

		result.gpuType = gpuType;

	}

	return result;

}

/**
 * Performs a deep clone of the given buffer attribute.
 *
 * @param {BufferAttribute} attribute - The attribute to clone.
 * @return {BufferAttribute} The cloned attribute.
 */
function deepCloneAttribute( attribute ) {

	if ( attribute.isInstancedInterleavedBufferAttribute || attribute.isInterleavedBufferAttribute ) {

		return deinterleaveAttribute( attribute );

	}

	if ( attribute.isInstancedBufferAttribute ) {

		return new InstancedBufferAttribute().copy( attribute );

	}

	return new BufferAttribute().copy( attribute );

}

/**
 * Interleaves a set of attributes and returns a new array of corresponding attributes that share a
 * single {@link InterleavedBuffer} instance. All attributes must have compatible types.
 *
 * @param {Array<BufferAttribute>} attributes - The attributes to interleave.
 * @return {?Array<InterleavedBufferAttribute>} An array of interleaved attributes. If interleave does not succeed, the method returns `null`.
 */
function interleaveAttributes( attributes ) {

	// Interleaves the provided attributes into an InterleavedBuffer and returns
	// a set of InterleavedBufferAttributes for each attribute
	let TypedArray;
	let arrayLength = 0;
	let stride = 0;

	// calculate the length and type of the interleavedBuffer
	for ( let i = 0, l = attributes.length; i < l; ++ i ) {

		const attribute = attributes[ i ];

		if ( TypedArray === undefined ) TypedArray = attribute.array.constructor;
		if ( TypedArray !== attribute.array.constructor ) {

			console.error( 'AttributeBuffers of different types cannot be interleaved' );
			return null;

		}

		arrayLength += attribute.array.length;
		stride += attribute.itemSize;

	}

	// Create the set of buffer attributes
	const interleavedBuffer = new InterleavedBuffer( new TypedArray( arrayLength ), stride );
	let offset = 0;
	const res = [];
	const getters = [ 'getX', 'getY', 'getZ', 'getW' ];
	const setters = [ 'setX', 'setY', 'setZ', 'setW' ];

	for ( let j = 0, l = attributes.length; j < l; j ++ ) {

		const attribute = attributes[ j ];
		const itemSize = attribute.itemSize;
		const count = attribute.count;
		const iba = new InterleavedBufferAttribute( interleavedBuffer, itemSize, offset, attribute.normalized );
		res.push( iba );

		offset += itemSize;

		// Move the data for each attribute into the new interleavedBuffer
		// at the appropriate offset
		for ( let c = 0; c < count; c ++ ) {

			for ( let k = 0; k < itemSize; k ++ ) {

				iba[ setters[ k ] ]( c, attribute[ getters[ k ] ]( c ) );

			}

		}

	}

	return res;

}

/**
 * Returns a new, non-interleaved version of the given attribute.
 *
 * @param {InterleavedBufferAttribute} attribute - The interleaved attribute.
 * @return {BufferAttribute} The non-interleaved attribute.
 */
function deinterleaveAttribute( attribute ) {

	const cons = attribute.data.array.constructor;
	const count = attribute.count;
	const itemSize = attribute.itemSize;
	const normalized = attribute.normalized;

	const array = new cons( count * itemSize );
	let newAttribute;
	if ( attribute.isInstancedInterleavedBufferAttribute ) {

		newAttribute = new InstancedBufferAttribute( array, itemSize, normalized, attribute.meshPerAttribute );

	} else {

		newAttribute = new BufferAttribute( array, itemSize, normalized );

	}

	for ( let i = 0; i < count; i ++ ) {

		newAttribute.setX( i, attribute.getX( i ) );

		if ( itemSize >= 2 ) {

			newAttribute.setY( i, attribute.getY( i ) );

		}

		if ( itemSize >= 3 ) {

			newAttribute.setZ( i, attribute.getZ( i ) );

		}

		if ( itemSize >= 4 ) {

			newAttribute.setW( i, attribute.getW( i ) );

		}

	}

	return newAttribute;

}

/**
 * Deinterleaves all attributes on the given geometry.
 *
 * @param {BufferGeometry} geometry - The geometry to deinterleave.
 */
function deinterleaveGeometry( geometry ) {

	const attributes = geometry.attributes;
	const morphAttributes = geometry.morphAttributes;
	const attrMap = new Map();

	for ( const key in attributes ) {

		const attr = attributes[ key ];
		if ( attr.isInterleavedBufferAttribute ) {

			if ( ! attrMap.has( attr ) ) {

				attrMap.set( attr, deinterleaveAttribute( attr ) );

			}

			attributes[ key ] = attrMap.get( attr );

		}

	}

	for ( const key in morphAttributes ) {

		const morphAttribute = morphAttributes[ key ];

		for ( let i = 0, l = morphAttribute.length; i < l; i ++ ) {

			const attr = morphAttribute[ i ];
			if ( attr.isInterleavedBufferAttribute ) {

				if ( ! attrMap.has( attr ) ) {

					attrMap.set( attr, deinterleaveAttribute( attr ) );

				}

				morphAttribute[ i ] = attrMap.get( attr );

			}

		}

	}

}

/**
 * Returns the amount of bytes used by all attributes to represent the geometry.
 *
 * @param {BufferGeometry} geometry - The geometry.
 * @return {number} The estimate bytes used.
 */
function estimateBytesUsed( geometry ) {

	// Return the estimated memory used by this geometry in bytes
	// Calculate using itemSize, count, and BYTES_PER_ELEMENT to account
	// for InterleavedBufferAttributes.
	let mem = 0;
	for ( const name in geometry.attributes ) {

		const attr = geometry.getAttribute( name );
		mem += attr.count * attr.itemSize * attr.array.BYTES_PER_ELEMENT;

	}

	const indices = geometry.getIndex();
	mem += indices ? indices.count * indices.itemSize * indices.array.BYTES_PER_ELEMENT : 0;
	return mem;

}

/**
 * Returns a new geometry with vertices for which all similar vertex attributes (within tolerance) are merged.
 *
 * @param {BufferGeometry} geometry - The geometry to merge vertices for.
 * @param {number} [tolerance=1e-4] - The tolerance value.
 * @return {BufferGeometry} - The new geometry with merged vertices.
 */
function mergeVertices( geometry, tolerance = 1e-4 ) {

	tolerance = Math.max( tolerance, Number.EPSILON );

	// Generate an index buffer if the geometry doesn't have one, or optimize it
	// if it's already available.
	const hashToIndex = {};
	const indices = geometry.getIndex();
	const positions = geometry.getAttribute( 'position' );
	const vertexCount = indices ? indices.count : positions.count;

	// next value for triangle indices
	let nextIndex = 0;

	// attributes and new attribute arrays
	const attributeNames = Object.keys( geometry.attributes );
	const sourceIndices = [];
	const buffers = new Map();
	const newIndices = [];
	const getters = [ 'getX', 'getY', 'getZ', 'getW' ];

	// convert the error tolerance to an amount of decimal places to truncate to
	const halfTolerance = tolerance * 0.5;
	const exponent = Math.log10( 1 / tolerance );
	const hashMultiplier = Math.pow( 10, exponent );
	const hashAdditive = halfTolerance * hashMultiplier;
	for ( let i = 0; i < vertexCount; i ++ ) {

		const index = indices ? indices.getX( i ) : i;

		// Generate a hash for the vertex attributes at the current index 'i'
		let hash = '';
		for ( let j = 0, l = attributeNames.length; j < l; j ++ ) {

			const name = attributeNames[ j ];
			const attribute = geometry.getAttribute( name );
			const itemSize = attribute.itemSize;

			for ( let k = 0; k < itemSize; k ++ ) {

				// Math.trunc() preserves the full Number range, ~~ would wrap to int32
				hash += `${ Math.trunc( attribute[ getters[ k ] ]( index ) * hashMultiplier + hashAdditive ) },`;

			}

		}

		// Add another reference to the vertex if it's already
		// used by another index
		if ( hash in hashToIndex ) {

			newIndices.push( hashToIndex[ hash ] );

		} else {

			sourceIndices.push( index );

			hashToIndex[ hash ] = nextIndex;
			newIndices.push( nextIndex );
			nextIndex ++;

		}

	}

	// generate result BufferGeometry
	const result = geometry.clone();
	for ( const name in geometry.attributes ) {

		result.setAttribute( name, remapAttribute( geometry.attributes[ name ], sourceIndices, buffers ) );

	}

	for ( const name in geometry.morphAttributes ) {

		result.morphAttributes[ name ] = geometry.morphAttributes[ name ].map( attribute => remapAttribute( attribute, sourceIndices, buffers ) );

	}

	// indices

	result.setIndex( newIndices );

	return result;

}

/**
 * Converts the given geometry to the `TrianglesDrawMode` draw mode, which
 * corresponds to the `gl.TRIANGLES` primitive in WebGL. The conversion only
 * rewrites the index, so the geometry is modified in place and returned.
 *
 * @param {BufferGeometry} geometry - The geometry to convert.
 * @param {number} drawMode - The current draw mode.
 * @return {BufferGeometry} The converted geometry using `TrianglesDrawMode`.
 */
function toTrianglesDrawMode( geometry, drawMode ) {

	if ( drawMode === TrianglesDrawMode ) {

		console.warn( 'THREE.BufferGeometryUtils.toTrianglesDrawMode(): Geometry already defined as triangles.' );
		return geometry;

	}

	if ( drawMode === TriangleFanDrawMode || drawMode === TriangleStripDrawMode ) {

		let index = geometry.getIndex();

		// generate index if not present

		if ( index === null ) {

			const indices = [];

			const position = geometry.getAttribute( 'position' );

			if ( position !== undefined ) {

				for ( let i = 0; i < position.count; i ++ ) {

					indices.push( i );

				}

				geometry.setIndex( indices );
				index = geometry.getIndex();

			} else {

				console.error( 'THREE.BufferGeometryUtils.toTrianglesDrawMode(): Undefined position attribute. Processing not possible.' );
				return geometry;

			}

		}

		//

		const numberOfTriangles = index.count - 2;
		const newIndices = [];

		if ( drawMode === TriangleFanDrawMode ) {

			// gl.TRIANGLE_FAN

			for ( let i = 1; i <= numberOfTriangles; i ++ ) {

				newIndices.push( index.getX( 0 ) );
				newIndices.push( index.getX( i ) );
				newIndices.push( index.getX( i + 1 ) );

			}

		} else {

			// gl.TRIANGLE_STRIP

			for ( let i = 0; i < numberOfTriangles; i ++ ) {

				if ( i % 2 === 0 ) {

					newIndices.push( index.getX( i ) );
					newIndices.push( index.getX( i + 1 ) );
					newIndices.push( index.getX( i + 2 ) );

				} else {

					newIndices.push( index.getX( i + 2 ) );
					newIndices.push( index.getX( i + 1 ) );
					newIndices.push( index.getX( i ) );

				}

			}

		}

		if ( ( newIndices.length / 3 ) !== numberOfTriangles ) {

			console.error( 'THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unable to generate correct amount of triangles.' );

		}

		// updated indices

		geometry.setIndex( newIndices );
		geometry.clearGroups();

		return geometry;

	} else {

		console.error( 'THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unknown draw mode:', drawMode );
		return geometry;

	}

}

/**
 * Calculates the morphed attributes of a morphed/skinned BufferGeometry.
 *
 * Helpful for Raytracing or Decals (i.e. a `DecalGeometry` applied to a morphed Object with a `BufferGeometry`
 * will use the original `BufferGeometry`, not the morphed/skinned one, generating an incorrect result.
 * Using this function to create a shadow `Object3`D the `DecalGeometry` can be correctly generated).
 *
 * @param {Mesh|Line|Points} object - The 3D object to compute morph attributes for.
 * @return {Object} An object with original position/normal attributes and morphed ones.
 */
function computeMorphedAttributes( object ) {

	const _vA = new Vector3();
	const _vB = new Vector3();
	const _vC = new Vector3();

	const _tempA = new Vector3();
	const _tempB = new Vector3();
	const _tempC = new Vector3();

	const _morphA = new Vector3();
	const _morphB = new Vector3();
	const _morphC = new Vector3();

	function _calculateMorphedAttributeData(
		object,
		attribute,
		morphAttribute,
		morphTargetsRelative,
		a,
		b,
		c,
		modifiedAttributeArray
	) {

		_vA.fromBufferAttribute( attribute, a );
		_vB.fromBufferAttribute( attribute, b );
		_vC.fromBufferAttribute( attribute, c );

		const morphInfluences = object.morphTargetInfluences;

		if ( morphAttribute && morphInfluences ) {

			_morphA.set( 0, 0, 0 );
			_morphB.set( 0, 0, 0 );
			_morphC.set( 0, 0, 0 );

			for ( let i = 0, il = morphAttribute.length; i < il; i ++ ) {

				const influence = morphInfluences[ i ];
				const morph = morphAttribute[ i ];

				if ( influence === 0 ) continue;

				_tempA.fromBufferAttribute( morph, a );
				_tempB.fromBufferAttribute( morph, b );
				_tempC.fromBufferAttribute( morph, c );

				if ( morphTargetsRelative ) {

					_morphA.addScaledVector( _tempA, influence );
					_morphB.addScaledVector( _tempB, influence );
					_morphC.addScaledVector( _tempC, influence );

				} else {

					_morphA.addScaledVector( _tempA.sub( _vA ), influence );
					_morphB.addScaledVector( _tempB.sub( _vB ), influence );
					_morphC.addScaledVector( _tempC.sub( _vC ), influence );

				}

			}

			_vA.add( _morphA );
			_vB.add( _morphB );
			_vC.add( _morphC );

		}

		if ( object.isSkinnedMesh ) {

			object.applyBoneTransform( a, _vA );
			object.applyBoneTransform( b, _vB );
			object.applyBoneTransform( c, _vC );

		}

		modifiedAttributeArray[ a * 3 + 0 ] = _vA.x;
		modifiedAttributeArray[ a * 3 + 1 ] = _vA.y;
		modifiedAttributeArray[ a * 3 + 2 ] = _vA.z;
		modifiedAttributeArray[ b * 3 + 0 ] = _vB.x;
		modifiedAttributeArray[ b * 3 + 1 ] = _vB.y;
		modifiedAttributeArray[ b * 3 + 2 ] = _vB.z;
		modifiedAttributeArray[ c * 3 + 0 ] = _vC.x;
		modifiedAttributeArray[ c * 3 + 1 ] = _vC.y;
		modifiedAttributeArray[ c * 3 + 2 ] = _vC.z;

	}

	const geometry = object.geometry;
	const material = object.material;

	let a, b, c;
	const index = geometry.index;
	const positionAttribute = geometry.attributes.position;
	const morphPosition = geometry.morphAttributes.position;
	const morphTargetsRelative = geometry.morphTargetsRelative;
	const normalAttribute = geometry.attributes.normal;
	const morphNormal = geometry.morphAttributes.normal;

	const groups = geometry.groups;
	const drawRange = geometry.drawRange;
	let i, j, il, jl;
	let group;
	let start, end;

	const modifiedPosition = new Float32Array( positionAttribute.count * positionAttribute.itemSize );
	const modifiedNormal = new Float32Array( normalAttribute.count * normalAttribute.itemSize );

	if ( index !== null ) {

		// indexed buffer geometry

		if ( Array.isArray( material ) ) {

			for ( i = 0, il = groups.length; i < il; i ++ ) {

				group = groups[ i ];

				start = Math.max( group.start, drawRange.start );
				end = Math.min( ( group.start + group.count ), ( drawRange.start + drawRange.count ) );

				for ( j = start, jl = end; j < jl; j += 3 ) {

					a = index.getX( j );
					b = index.getX( j + 1 );
					c = index.getX( j + 2 );

					_calculateMorphedAttributeData(
						object,
						positionAttribute,
						morphPosition,
						morphTargetsRelative,
						a, b, c,
						modifiedPosition
					);

					_calculateMorphedAttributeData(
						object,
						normalAttribute,
						morphNormal,
						morphTargetsRelative,
						a, b, c,
						modifiedNormal
					);

				}

			}

		} else {

			start = Math.max( 0, drawRange.start );
			end = Math.min( index.count, ( drawRange.start + drawRange.count ) );

			for ( i = start, il = end; i < il; i += 3 ) {

				a = index.getX( i );
				b = index.getX( i + 1 );
				c = index.getX( i + 2 );

				_calculateMorphedAttributeData(
					object,
					positionAttribute,
					morphPosition,
					morphTargetsRelative,
					a, b, c,
					modifiedPosition
				);

				_calculateMorphedAttributeData(
					object,
					normalAttribute,
					morphNormal,
					morphTargetsRelative,
					a, b, c,
					modifiedNormal
				);

			}

		}

	} else {

		// non-indexed buffer geometry

		if ( Array.isArray( material ) ) {

			for ( i = 0, il = groups.length; i < il; i ++ ) {

				group = groups[ i ];

				start = Math.max( group.start, drawRange.start );
				end = Math.min( ( group.start + group.count ), ( drawRange.start + drawRange.count ) );

				for ( j = start, jl = end; j < jl; j += 3 ) {

					a = j;
					b = j + 1;
					c = j + 2;

					_calculateMorphedAttributeData(
						object,
						positionAttribute,
						morphPosition,
						morphTargetsRelative,
						a, b, c,
						modifiedPosition
					);

					_calculateMorphedAttributeData(
						object,
						normalAttribute,
						morphNormal,
						morphTargetsRelative,
						a, b, c,
						modifiedNormal
					);

				}

			}

		} else {

			start = Math.max( 0, drawRange.start );
			end = Math.min( positionAttribute.count, ( drawRange.start + drawRange.count ) );

			for ( i = start, il = end; i < il; i += 3 ) {

				a = i;
				b = i + 1;
				c = i + 2;

				_calculateMorphedAttributeData(
					object,
					positionAttribute,
					morphPosition,
					morphTargetsRelative,
					a, b, c,
					modifiedPosition
				);

				_calculateMorphedAttributeData(
					object,
					normalAttribute,
					morphNormal,
					morphTargetsRelative,
					a, b, c,
					modifiedNormal
				);

			}

		}

	}

	const morphedPositionAttribute = new Float32BufferAttribute( modifiedPosition, 3 );
	const morphedNormalAttribute = new Float32BufferAttribute( modifiedNormal, 3 );

	return {

		positionAttribute: positionAttribute,
		normalAttribute: normalAttribute,
		morphedPositionAttribute: morphedPositionAttribute,
		morphedNormalAttribute: morphedNormalAttribute

	};

}

/**
 * Merges the {@link BufferGeometry#groups} for the given geometry.
 *
 * @param {BufferGeometry} geometry - The geometry to modify.
 * @return {BufferGeometry} - The updated geometry
 */
function mergeGroups( geometry ) {

	if ( geometry.groups.length === 0 ) {

		console.warn( 'THREE.BufferGeometryUtils.mergeGroups(): No groups are defined. Nothing to merge.' );
		return geometry;

	}

	let groups = geometry.groups;

	// sort groups by material index

	groups = groups.sort( ( a, b ) => {

		if ( a.materialIndex !== b.materialIndex ) return a.materialIndex - b.materialIndex;

		return a.start - b.start;

	} );

	// create index for non-indexed geometries

	if ( geometry.getIndex() === null ) {

		const positionAttribute = geometry.getAttribute( 'position' );
		const indices = [];

		for ( let i = 0; i < positionAttribute.count; i += 3 ) {

			indices.push( i, i + 1, i + 2 );

		}

		geometry.setIndex( indices );

	}

	// sort index

	const index = geometry.getIndex();

	const newIndices = [];

	for ( let i = 0; i < groups.length; i ++ ) {

		const group = groups[ i ];

		if ( group.count === Infinity ) group.count = index.count - group.start;

		const groupStart = group.start;
		const groupLength = groupStart + group.count;

		for ( let j = groupStart; j < groupLength; j ++ ) {

			newIndices.push( index.getX( j ) );

		}

	}

	geometry.dispose(); // Required to force buffer recreation
	geometry.setIndex( newIndices );

	// update groups indices

	let start = 0;

	for ( let i = 0; i < groups.length; i ++ ) {

		const group = groups[ i ];

		group.start = start;
		start += group.count;

	}

	// merge groups

	let currentGroup = groups[ 0 ];

	geometry.groups = [ currentGroup ];

	for ( let i = 1; i < groups.length; i ++ ) {

		const group = groups[ i ];

		if ( currentGroup.materialIndex === group.materialIndex ) {

			currentGroup.count += group.count;

		} else {

			currentGroup = group;
			geometry.groups.push( currentGroup );

		}

	}

	return geometry;

}

/**
 * Modifies the supplied geometry if it is non-indexed, otherwise creates a new,
 * non-indexed geometry. Returns the geometry with smooth normals everywhere except
 * faces that meet at an angle greater than the crease angle.
 *
 * @param {BufferGeometry} geometry - The geometry to modify.
 * @param {number} [creaseAngle=Math.PI/3] - The crease angle in radians.
 * @return {BufferGeometry} - The updated geometry
 */
function toCreasedNormals( geometry, creaseAngle = Math.PI / 3 /* 60 degrees */ ) {

	// BufferGeometry.toNonIndexed() warns if the geometry is non-indexed
	// and returns the original geometry
	const resultGeometry = geometry.index ? geometry.toNonIndexed() : geometry;
	const posAttr = resultGeometry.attributes.position;
	const vertexCount = posAttr.count;

	let positions;

	if ( posAttr.isBufferAttribute === true && posAttr.itemSize === 3 && posAttr.normalized === false ) {

		positions = posAttr.array;

	} else {

		// flatten the position buffer so the math below operates on plain numbers
		positions = new Float64Array( vertexCount * 3 );

		for ( let i = 0; i < vertexCount; i ++ ) {

			positions[ 3 * i + 0 ] = posAttr.getX( i );
			positions[ 3 * i + 1 ] = posAttr.getY( i );
			positions[ 3 * i + 2 ] = posAttr.getZ( i );

		}

	}

	const creaseDot = Math.cos( creaseAngle );
	const hashMultiplier = ( 1 + 1e-10 ) * 1e2;
	const faceCount = vertexCount / 3;

	// compute the normal of each face
	const faceNormals = new Float64Array( faceCount * 3 );
	for ( let f = 0; f < faceCount; f ++ ) {

		const f9 = 9 * f;
		const ax = positions[ f9 + 0 ], ay = positions[ f9 + 1 ], az = positions[ f9 + 2 ];
		const bx = positions[ f9 + 3 ], by = positions[ f9 + 4 ], bz = positions[ f9 + 5 ];
		const cx = positions[ f9 + 6 ], cy = positions[ f9 + 7 ], cz = positions[ f9 + 8 ];

		const v1x = cx - bx, v1y = cy - by, v1z = cz - bz;
		const v2x = ax - bx, v2y = ay - by, v2z = az - bz;

		const nx = v1y * v2z - v1z * v2y;
		const ny = v1z * v2x - v1x * v2z;
		const nz = v1x * v2y - v1y * v2x;

		const invLength = 1 / ( Math.sqrt( nx * nx + ny * ny + nz * nz ) || 1 );
		faceNormals[ 3 * f + 0 ] = nx * invLength;
		faceNormals[ 3 * f + 1 ] = ny * invLength;
		faceNormals[ 3 * f + 2 ] = nz * invLength;

	}

	// assign an id to each vertex, sharing the id between vertices with the same
	// quantized position via an open-addressed hash table (slots hold id + 1, 0 means empty)
	const vertexIds = new Int32Array( vertexCount );
	const quantized = new Float64Array( vertexCount * 3 );

	let tableSize = 1;
	while ( tableSize < vertexCount * 2 ) tableSize <<= 1;
	const tableMask = tableSize - 1;
	const table = new Int32Array( tableSize );

	let uniqueCount = 0;
	for ( let i = 0; i < vertexCount; i ++ ) {

		const i3 = 3 * i;
		const qx = Math.trunc( positions[ i3 + 0 ] * hashMultiplier );
		const qy = Math.trunc( positions[ i3 + 1 ] * hashMultiplier );
		const qz = Math.trunc( positions[ i3 + 2 ] * hashMultiplier );

		let slot = ( Math.imul( qx, 73856093 ) ^ Math.imul( qy, 19349663 ) ^ Math.imul( qz, 83492791 ) ) & tableMask;

		while ( true ) {

			const id = table[ slot ];

			if ( id === 0 ) {

				const q3 = 3 * uniqueCount;
				quantized[ q3 + 0 ] = qx;
				quantized[ q3 + 1 ] = qy;
				quantized[ q3 + 2 ] = qz;

				table[ slot ] = uniqueCount + 1;
				vertexIds[ i ] = uniqueCount ++;
				break;

			}

			const q3 = 3 * ( id - 1 );

			if ( quantized[ q3 + 0 ] === qx && quantized[ q3 + 1 ] === qy && quantized[ q3 + 2 ] === qz ) {

				vertexIds[ i ] = id - 1;
				break;

			}

			slot = ( slot + 1 ) & tableMask;

		}

	}

	// bucket the faces surrounding each unique vertex position
	const bucketOffsets = new Int32Array( uniqueCount + 1 );
	for ( let i = 0; i < vertexCount; i ++ ) bucketOffsets[ vertexIds[ i ] + 1 ] ++;
	for ( let i = 0; i < uniqueCount; i ++ ) bucketOffsets[ i + 1 ] += bucketOffsets[ i ];

	const bucketFaces = new Int32Array( vertexCount );
	const bucketCursors = bucketOffsets.slice( 0, uniqueCount );
	for ( let f = 0; f < faceCount; f ++ ) {

		const f3 = 3 * f;
		bucketFaces[ bucketCursors[ vertexIds[ f3 + 0 ] ] ++ ] = f;
		bucketFaces[ bucketCursors[ vertexIds[ f3 + 1 ] ] ++ ] = f;
		bucketFaces[ bucketCursors[ vertexIds[ f3 + 2 ] ] ++ ] = f;

	}

	// average the normals of the faces surrounding each vertex if they are within the
	// provided crease threshold
	const normalArray = new Float32Array( vertexCount * 3 );
	for ( let f = 0; f < faceCount; f ++ ) {

		const f3 = 3 * f;
		const nx = faceNormals[ f3 + 0 ];
		const ny = faceNormals[ f3 + 1 ];
		const nz = faceNormals[ f3 + 2 ];

		for ( let n = 0; n < 3; n ++ ) {

			const i = f3 + n;
			const id = vertexIds[ i ];

			let sumX = 0, sumY = 0, sumZ = 0;

			for ( let k = bucketOffsets[ id ], end = bucketOffsets[ id + 1 ]; k < end; k ++ ) {

				const o3 = 3 * bucketFaces[ k ];
				const ox = faceNormals[ o3 + 0 ];
				const oy = faceNormals[ o3 + 1 ];
				const oz = faceNormals[ o3 + 2 ];

				if ( nx * ox + ny * oy + nz * oz > creaseDot ) {

					sumX += ox;
					sumY += oy;
					sumZ += oz;

				}

			}

			const invLength = 1 / ( Math.sqrt( sumX * sumX + sumY * sumY + sumZ * sumZ ) || 1 );
			normalArray[ 3 * i + 0 ] = sumX * invLength;
			normalArray[ 3 * i + 1 ] = sumY * invLength;
			normalArray[ 3 * i + 2 ] = sumZ * invLength;

		}

	}

	resultGeometry.setAttribute( 'normal', new BufferAttribute( normalArray, 3, false ) );
	return resultGeometry;

}

/**
 * Copies attribute entries in the order specified by the source vertex indices.
 * Preserves raw values, attribute type and metadata. Reuse the same buffer map
 * across calls to preserve shared interleaved buffers for the same mapping.
 *
 * @param {BufferAttribute|InterleavedBufferAttribute} attribute - The source attribute.
 * @param {Array<number>|TypedArray} sourceIndices - The source index for each output vertex.
 * @param {Map<InterleavedBuffer, InterleavedBuffer>} [buffers] - Shared interleaved buffer copies.
 * @return {BufferAttribute|InterleavedBufferAttribute} The remapped attribute.
 */
function remapAttribute( attribute, sourceIndices, buffers = new Map() ) {

	const interleaved = attribute.isInterleavedBufferAttribute;
	const source = interleaved ? attribute.data : attribute;
	const stride = interleaved ? source.stride : attribute.itemSize;
	let data = interleaved ? buffers.get( source ) : undefined;

	if ( data === undefined ) {

		const array = new source.array.constructor( sourceIndices.length * stride );
		for ( let i = 0; i < sourceIndices.length; i ++ ) {

			for ( let j = 0; j < stride; j ++ ) array[ i * stride + j ] = source.array[ sourceIndices[ i ] * stride + j ];

		}

		data = interleaved
			? new source.constructor( array, stride, source.meshPerAttribute )
			: new attribute.constructor( array, attribute.itemSize, attribute.normalized, attribute.meshPerAttribute );
		data.setUsage( source.usage );
		if ( interleaved ) buffers.set( source, data );

	}

	const result = interleaved ? new attribute.constructor( data, attribute.itemSize, attribute.offset, attribute.normalized ) : data;
	result.name = attribute.name;
	if ( ! interleaved ) result.gpuType = attribute.gpuType;
	return result;

}


return {mergeGeometries};
})();
const {RoundedBoxGeometry} = (() => {
const {
	BoxGeometry,
	Vector3
} = T;

const _tempNormal = new Vector3();

function getUv( faceDirVector, normal, uvAxis, projectionAxis, radius, sideLength ) {

	const totArcLength = 2 * Math.PI * radius / 4;

	// length of the planes between the arcs on each axis
	const centerLength = Math.max( sideLength - 2 * radius, 0 );
	const halfArc = Math.PI / 4;

	// Get the vector projected onto the Y plane
	_tempNormal.copy( normal );
	_tempNormal[ projectionAxis ] = 0;
	_tempNormal.normalize();

	// total amount of UV space alloted to a single arc
	const arcUvRatio = 0.5 * totArcLength / ( totArcLength + centerLength );

	// the distance along one arc the point is at
	const arcAngleRatio = 1.0 - ( _tempNormal.angleTo( faceDirVector ) / halfArc );

	if ( Math.sign( _tempNormal[ uvAxis ] ) === 1 ) {

		return arcAngleRatio * arcUvRatio;

	} else {

		// total amount of UV space alloted to the plane between the arcs
		const lenUv = centerLength / ( totArcLength + centerLength );
		return lenUv + arcUvRatio + arcUvRatio * ( 1.0 - arcAngleRatio );

	}

}

/**
 * A special type of box geometry with rounded corners and edges.
 *
 * ```js
 * const geometry = new U.RoundedBoxGeometry();
 * const material = new THREE.MeshStandardMaterial( { color: 0x00ff00 } );
 * const cube = new THREE.Mesh( geometry, material );
 * scene.add( cube );
 * ```
 *
 * @augments BoxGeometry
 * @three_import import { U.RoundedBoxGeometry } from 'three/addons/geometries/U.RoundedBoxGeometry.js';
 */
class RoundedBoxGeometry extends BoxGeometry {

	/**
	 * Constructs a new rounded box geometry.
	 *
	 * @param {number} [width=1] - The width. That is, the length of the edges parallel to the X axis.
	 * @param {number} [height=1] - The height. That is, the length of the edges parallel to the Y axis.
	 * @param {number} [depth=1] - The depth. That is, the length of the edges parallel to the Z axis.
	 * @param {number} [segments=2] - Number of segments that form the rounded corners.
	 * @param {number} [radius=0.1] - The radius of the rounded corners.
	 */
	constructor( width = 1, height = 1, depth = 1, segments = 2, radius = 0.1 ) {

		// calculate total segments needed &
		// ensure it's odd so that we have a plane connecting the rounded corners
		const totalSegments = segments * 2 + 1;

		// ensure radius isn't bigger than shortest side
		radius = Math.min( width / 2, height / 2, depth / 2, radius );

		// start with a unit box geometry, its vertices will be modified to form the rounded box
		super( 1, 1, 1, totalSegments, totalSegments, totalSegments );

		this.type = 'U.RoundedBoxGeometry';

		/**
		 * Holds the constructor parameters that have been
		 * used to generate the geometry. Any modification
		 * after instantiation does not change the geometry.
		 *
		 * @type {Object}
		 */
		this.parameters = {
			width: width,
			height: height,
			depth: depth,
			segments: segments,
			radius: radius,
		};

		// if totalSegments is 1, no rounding is needed - return regular box
		if ( totalSegments === 1 ) return;

		const geometry2 = this.toNonIndexed();

		this.index = null;
		this.attributes.position = geometry2.attributes.position;
		this.attributes.normal = geometry2.attributes.normal;
		this.attributes.uv = geometry2.attributes.uv;

		//

		const position = new Vector3();
		const normal = new Vector3();

		const box = new Vector3( width, height, depth ).divideScalar( 2 ).subScalar( radius );

		const positions = this.attributes.position.array;
		const normals = this.attributes.normal.array;
		const uvs = this.attributes.uv.array;

		const faceTris = positions.length / 6;
		const faceDirVector = new Vector3();
		const halfSegmentSize = 0.5 / totalSegments;

		for ( let i = 0, j = 0; i < positions.length; i += 3, j += 2 ) {

			position.fromArray( positions, i );
			normal.copy( position );
			normal.x -= Math.sign( normal.x ) * halfSegmentSize;
			normal.y -= Math.sign( normal.y ) * halfSegmentSize;
			normal.z -= Math.sign( normal.z ) * halfSegmentSize;
			normal.normalize();

			positions[ i + 0 ] = box.x * Math.sign( position.x ) + normal.x * radius;
			positions[ i + 1 ] = box.y * Math.sign( position.y ) + normal.y * radius;
			positions[ i + 2 ] = box.z * Math.sign( position.z ) + normal.z * radius;

			normals[ i + 0 ] = normal.x;
			normals[ i + 1 ] = normal.y;
			normals[ i + 2 ] = normal.z;

			const side = Math.floor( i / faceTris );

			switch ( side ) {

				case 0: // right

					// generate UVs along Z then Y
					faceDirVector.set( 1, 0, 0 );
					uvs[ j + 0 ] = getUv( faceDirVector, normal, 'z', 'y', radius, depth );
					uvs[ j + 1 ] = 1.0 - getUv( faceDirVector, normal, 'y', 'z', radius, height );
					break;

				case 1: // left

					// generate UVs along Z then Y
					faceDirVector.set( - 1, 0, 0 );
					uvs[ j + 0 ] = 1.0 - getUv( faceDirVector, normal, 'z', 'y', radius, depth );
					uvs[ j + 1 ] = 1.0 - getUv( faceDirVector, normal, 'y', 'z', radius, height );
					break;

				case 2: // top

					// generate UVs along X then Z
					faceDirVector.set( 0, 1, 0 );
					uvs[ j + 0 ] = 1.0 - getUv( faceDirVector, normal, 'x', 'z', radius, width );
					uvs[ j + 1 ] = getUv( faceDirVector, normal, 'z', 'x', radius, depth );
					break;

				case 3: // bottom

					// generate UVs along X then Z
					faceDirVector.set( 0, - 1, 0 );
					uvs[ j + 0 ] = 1.0 - getUv( faceDirVector, normal, 'x', 'z', radius, width );
					uvs[ j + 1 ] = 1.0 - getUv( faceDirVector, normal, 'z', 'x', radius, depth );
					break;

				case 4: // front

					// generate UVs along X then Y
					faceDirVector.set( 0, 0, 1 );
					uvs[ j + 0 ] = 1.0 - getUv( faceDirVector, normal, 'x', 'y', radius, width );
					uvs[ j + 1 ] = 1.0 - getUv( faceDirVector, normal, 'y', 'x', radius, height );
					break;

				case 5: // back

					// generate UVs along X then Y
					faceDirVector.set( 0, 0, - 1 );
					uvs[ j + 0 ] = getUv( faceDirVector, normal, 'x', 'y', radius, width );
					uvs[ j + 1 ] = 1.0 - getUv( faceDirVector, normal, 'y', 'x', radius, height );
					break;

			}

		}

	}

	/**
	 * Factory method for creating an instance of this class from the given
	 * JSON object.
	 *
	 * @param {Object} data - A JSON object representing the serialized geometry.
	 * @returns {U.RoundedBoxGeometry} A new instance.
	 */
	static fromJSON( data ) {

		return new U.RoundedBoxGeometry(
			data.width,
			data.height,
			data.depth,
			data.segments,
			data.radius
		);

	}


}


return {RoundedBoxGeometry};
})();
  return { mergeGeometries, RoundedBoxGeometry };
}
export async function createCanglan(T, opts = {}) {
  const U = makeUtilsCache(T);
  const GLTFLoaderClass = opts.GLTFLoader;
  const base = opts.base || 'assets/canglan/';
  // 加载读条：0~1 进度 + 阶段文案；阶段之间 await 让出主线程，让黑屏读条动画/进度能真正绘制
  const __cglProg = typeof opts.onProgress === 'function' ? opts.onProgress : null;
  const __cglReport = (p, label) => { if (__cglProg) { try { __cglProg(p, label); } catch {} } };
  const __cglYield = () => new Promise((r) => setTimeout(r, 0));
  const __cglStage = async (p, label) => { __cglReport(p, label); await __cglYield(); };
  __cglReport(0.02, '叩开谷门');

const A = { tex: {}, glb: {}, aniso: 8 };
const SETS = ['grass','forest','river','cliff','brick','marble','roof','wood','block','bark','metal','sand'];
const GLBS = ['rock_moss_set_01','rock_moss_set_02','namaqualand_boulder_02','fern_02','shrub_02','tree_stump_01'];
async function loadAssets(base, onProgress) {
  const tl = new T.ImageBitmapLoader(); tl.setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const gl = new GLTFLoaderClass(); let done = 0; const total = SETS.length * 2 + GLBS.length;
  const jobs = []; const run = (p) => jobs.push(p);
  for (const s of SETS) for (const k of ['c', 'n']) run(tl.loadAsync(base + 'tex/' + s + '_' + k + '.webp').then((im) => { A.tex[s + '_' + k] = im; done++; onProgress && onProgress(done / total); }));
  for (const g of GLBS) run(gl.loadAsync(base + 'env/' + g + '.glb').then((m) => { A.glb[g] = m; done++; onProgress && onProgress(done / total); }));
  await Promise.all(jobs); return A;
}
const texCache = new Map();
function tex(name) {
  if (texCache.has(name)) return texCache.get(name);
  const t = new T.Texture(A.tex[name]); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = A.aniso;
  t.colorSpace = name.endsWith('_c') ? T.SRGBColorSpace : T.NoColorSpace; t.needsUpdate = true;
  texCache.set(name, t); return t;
}
function packNR(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => { prev && prev.call(mat, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * texture2D(normalMap, vNormalMapUv).b * 1.6, .04, 1.);')
      .replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps.replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', 'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0; mapN.z = sqrt(max(.05, 1. - dot(mapN.xy, mapN.xy)));')); };
  return mat;
}
function pbr(set, o = {}) { const { ns = 1, ...rest } = o; return packNR(new T.MeshStandardMaterial({ map: tex(set + '_c'), normalMap: tex(set + '_n'), normalScale: new T.Vector2(ns, ns), roughness: 1, metalness: 0, ...rest })); }
function texArray(names, srgb, size = 1024) {
  const c = new OffscreenCanvas(size, size), g = c.getContext('2d', { willReadFrequently: true }), d = new Uint8Array(size * size * 4 * names.length);
  names.forEach((n, i) => { g.drawImage(A.tex[n], 0, 0, size, size); d.set(g.getImageData(0, 0, size, size).data, i * size * size * 4); });
  const t = new T.DataArrayTexture(d, size, size, names.length); t.format = T.RGBAFormat; t.type = T.UnsignedByteType; t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = A.aniso;
  t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.needsUpdate = true; return t;
}
const AS = { A, loadAssets, tex, pbr, texArray };
var __cglOcclude;

const {noise,fbm,smooth,lerp,Rand} = (() => {
/** Value noise + fbm used for terrain, scattering and procedural textures. */
const P = new Float32Array(65536); { let s = 12345; for (let i = 0; i < 65536; i++) { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; P[i] = (s >>> 8) / 0x7fffff; } }
const h = (i, j) => P[((i * 374761 + j * 668265) ^ (j * 1274)) & 65535];
function noise(x, y) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; }
function fbm(x, y, o = 4) { let a = 0.5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += noise(x, y) * a; n += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / n; }
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
class Rand { constructor(s = 1) { this.s = s >>> 0; } n() { let t = (this.s = (this.s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } r(a, b) { return a + (b - a) * this.n(); } pick(a) { return a[(this.n() * a.length) | 0]; } }

return {noise,fbm,smooth,lerp,Rand};
})();
const {HALF,SIZE,BLUE,RED,NEUTRAL,QUADS,LANES,LANE_KEYS,LANE_HW,BASES,BASE_R,FOUNTAINS,FOUNTAIN_R,RIVER_HW,PIT_R,DRAGON_PIT,OVERLORD_PIT,riverOffset,PATHS,PATH_HW,CAMPS,BUSHES,TOWERS,OBSTACLES,segDist,polyDist,riverDist,laneDist,pathDist,baseDist,pitDist,walkSdfExact,walkSdf,cellOf,bushGrid,bushAt,LANE_LEN,laneProgress,lanePoint} = (() => {
/**
 * Battlefield layout. The world is the XZ plane, +Z towards the default camera.
 * Blue base sits bottom-left, red base top-right. The map is mirrored four ways so both teams get
 * identical strategic geometry:  Q0 blue-top, Q1 blue-bottom, Q2 red-top, Q3 red-bottom.
 */
const HALF = 72;
const SIZE = HALF * 2;
const BLUE = 0, RED = 1, NEUTRAL = 2;

const QUADS = [
  (x, z) => [x, z],
  (x, z) => [-z, -x],
  (x, z) => [z, x],
  (x, z) => [-x, -z],
];

const arc = (cx, cz, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => {
  const a = a0 + ((a1 - a0) * i) / n;
  return [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
});

const TOP = [[-54, 54], [-57, 32], [-57, -42], ...arc(-42, -42, 15, Math.PI, Math.PI * 1.5, 6).slice(1), [32, -57], [54, -54]];
const MID = [[-54, 54], [54, -54]];
const BOT = TOP.map(([x, z]) => [-z, -x]);
/** Lane waypoints ordered from the blue base to the red base. */
const LANES = { top: TOP, mid: MID, bot: BOT };
const LANE_KEYS = ['top', 'mid', 'bot'];
const LANE_HW = { top: 6.4, mid: 6.2, bot: 6.4 };

const BASES = [{ x: -54, z: 54 }, { x: 54, z: -54 }];
const BASE_R = 19;
const FOUNTAINS = [{ x: -63.5, z: 63.5 }, { x: 63.5, z: -63.5 }];
const FOUNTAIN_R = 6.5;
const RIVER_HW = 6.6;
const PIT_R = 10.5;
const DRAGON_PIT = { x: 31, z: 31 };
const OVERLORD_PIT = { x: -31, z: -31 };

function riverOffset(t) { // sideways meander along the x = z axis, zero at the mid crossing
  return Math.sin(t * 0.085) * 1.6 * Math.min(1, Math.abs(t) / 12);
}

const JPATHS = [ // blue-top quadrant corridors
  [[-46, 38], [-42, 20]], [[-42, 20], [-40, 2]], [[-42, 20], [-57, 22]], [[-40, 2], [-57, -7]],
  [[-40, 2], [-25, 5]], [[-25, 5], [-14, 14]], [[-25, 5], [-12, -12]], [[-40, 2], [-37, -14], [-28, -24]],
  [[-37, -14], [-25, 5]], [[-37, -14], [-50, -24], [-57, -27]], [[-42, 20], [-25, 5]],
];
const PATH_HW = 3.1;
const CAMP_SPOTS = [ // blue-top quadrant camps
  { key: 'buff', x: -40, z: 2, r: 6.0 }, { key: 'pack', x: -42, z: 20, r: 5.4 }, { key: 'small', x: -25, z: 5, r: 5.2 },
];
const CAMP_TYPES = { 0: { buff: 'azure', pack: 'wolf', small: 'bird' }, 1: { buff: 'ember', pack: 'golem', small: 'fire' } };
const CAMPS = [];
QUADS.forEach((q, qi) => CAMP_SPOTS.forEach((c) => {
  const [x, z] = q(c.x, c.z);
  CAMPS.push({ id: `${qi}-${c.key}`, type: CAMP_TYPES[qi % 2][c.key], x, z, r: c.r, side: qi < 2 ? BLUE : RED });
}));
CAMPS.push({ id: 'river-n', type: 'sprite', x: -15.5, z: -15.5, r: 5, side: NEUTRAL });
CAMPS.push({ id: 'river-s', type: 'sprite', x: 15.5, z: 15.5, r: 5, side: NEUTRAL });
CAMPS.push({ id: 'dragon', type: 'dragon', x: DRAGON_PIT.x, z: DRAGON_PIT.z, r: PIT_R, side: NEUTRAL, epic: true });
CAMPS.push({ id: 'overlord', type: 'overlord', x: OVERLORD_PIT.x, z: OVERLORD_PIT.z, r: PIT_R, side: NEUTRAL, epic: true });

const PATHS = QUADS.flatMap((q) => JPATHS.map((p) => p.map(([x, z]) => q(x, z))));

/** Bushes: capsules [x1,z1,x2,z2,halfWidth]. */
const BUSH_Q = [
  [-61.8, -26, -61.8, -34, 1.5], [-61.8, 10, -61.8, 15, 1.5], [-52, -36, -52.5, -40, 1.5],
  [-36.5, -8, -38, -12, 1.8], [-31.5, 1.6, -34, 1, 1.6], [-9.5, -3.4, -13.5, -7, 1.8], [-44.5, 12, -44.5, 9.5, 1.7], [-22, -27, -24.5, -22.5, 1.5],
];
const BUSHES = QUADS.flatMap((q) => BUSH_Q.map(([a, b, c, d, w]) => {
  const [x1, z1] = q(a, b), [x2, z2] = q(c, d);
  return { x1, z1, x2, z2, w };
}));
BUSHES.forEach((b, i) => { b.id = i + 1; });

/** Towers. tier 1 = outer, 2 = inner, 3 = high ground, 4 = base crystal. */
const TOWERS = [];
const addTower = (lane, tier, x, z) => {
  TOWERS.push({ team: BLUE, lane, tier, x, z }, { team: RED, lane, tier, x: lane === 'mid' ? -x : z, z: lane === 'mid' ? -z : x });
};
addTower('top', 1, -52.6, -20); addTower('top', 2, -61.2, 4); addTower('top', 3, -52.8, 31);
addTower('mid', 1, -12.2, 18.2); addTower('mid', 2, -27.6, 21.8); addTower('mid', 3, -36.2, 41.4);
addTower('bot', 1, 20, 52.6); addTower('bot', 2, -4, 61.2); addTower('bot', 3, -31, 52.8);
// bottom lane red towers are the mirror of the bottom blue ones across x = z, like the top lane
TOWERS.push({ team: BLUE, lane: 'base', tier: 4, x: -54, z: 54 }, { team: RED, lane: 'base', tier: 4, x: 54, z: -54 });

/** Solid props that also block movement: {x,z,r}. The renderer places statues / pillars here. */
const OBSTACLES = [];
for (const s of [1, -1]) {
  for (const pit of [DRAGON_PIT, OVERLORD_PIT]) {
    const a = Math.atan2(pit.z, pit.x) + Math.PI / 2 * s;
    for (const o of [-0.5, 0.5]) OBSTACLES.push({ x: pit.x + Math.cos(a + o) * 9.6, z: pit.z + Math.sin(a + o) * 9.6, r: 1, kind: 'pillar' });
  }
}

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  let t = l ? ((px - ax) * dx + (pz - az) * dz) / l : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
function polyDist(px, pz, pts) {
  let d = 1e9;
  for (let i = 1; i < pts.length; i++) d = Math.min(d, segDist(px, pz, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]));
  return d;
}
function riverDist(x, z) { // signed-ish distance from the river centre line
  const t = (x + z) / Math.SQRT2, s = (x - z) / Math.SQRT2;
  return Math.abs(s - riverOffset(t));
}
const laneDist = (x, z) => Math.min(polyDist(x, z, TOP) - 6.4, polyDist(x, z, MID) - 6.2, polyDist(x, z, BOT) - 6.4);
const pathDist = (x, z) => {
  let d = 1e9;
  for (const p of PATHS) d = Math.min(d, polyDist(x, z, p) - PATH_HW);
  for (const c of CAMPS) if (c.side !== NEUTRAL) d = Math.min(d, Math.hypot(x - c.x, z - c.z) - c.r);
  return d;
};
const baseDist = (x, z) => Math.min(Math.hypot(x + 54, z - 54), Math.hypot(x - 54, z + 54)) - BASE_R;
const pitDist = (x, z) => Math.min(Math.hypot(x - 31, z - 31), Math.hypot(x + 31, z + 31)) - PIT_R;

/** Signed distance to the walkable region: negative = walkable, positive = inside walls. */
function walkSdfExact(x, z) {
  let d = Math.min(laneDist(x, z), pathDist(x, z), baseDist(x, z), pitDist(x, z), riverDist(x, z) - RIVER_HW);
  const edge = Math.max(Math.abs(x), Math.abs(z)) - (HALF - 3.5);
  return Math.max(d, edge);
}

const RES = 2, N = SIZE * RES + 1; // half-unit SDF samples
const sdfGrid = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) sdfGrid[j * N + i] = walkSdfExact(i / RES - HALF, j / RES - HALF);
function walkSdf(x, z) {
  let u = (x + HALF) * RES, v = (z + HALF) * RES;
  u = u < 0 ? 0 : u > N - 1.001 ? N - 1.001 : u; v = v < 0 ? 0 : v > N - 1.001 ? N - 1.001 : v;
  const i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * N + i;
  return (sdfGrid[k] * (1 - fu) + sdfGrid[k + 1] * fu) * (1 - fv) + (sdfGrid[k + N] * (1 - fu) + sdfGrid[k + N + 1] * fu) * fv;
}

/* --- cell grids (1 unit) used by navigation & vision --- */
const cellOf = (x, z) => {
  const i = Math.max(0, Math.min(SIZE - 1, Math.floor(x + HALF))), j = Math.max(0, Math.min(SIZE - 1, Math.floor(z + HALF)));
  return j * SIZE + i;
};
const bushGrid = new Uint8Array(SIZE * SIZE);
for (const b of BUSHES) {
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const x = i + 0.5 - HALF, z = j + 0.5 - HALF;
    if (Math.abs(x - b.x1) < 14 && Math.abs(z - b.z1) < 14 && segDist(x, z, b.x1, b.z1, b.x2, b.z2) < b.w + 0.35) bushGrid[j * SIZE + i] = b.id;
  }
}
const bushAt = (x, z) => bushGrid[cellOf(x, z)];

/** Distance along a lane polyline helpers. */
const LANE_LEN = {};
for (const k of LANE_KEYS) {
  let s = 0; const L = LANES[k]; const acc = [0];
  for (let i = 1; i < L.length; i++) { s += Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]); acc.push(s); }
  LANE_LEN[k] = { total: s, acc };
}
function laneProgress(lane, x, z) { // 0..total from the blue base
  const L = LANES[lane], acc = LANE_LEN[lane].acc; let best = 1e9, out = 0;
  for (let i = 1; i < L.length; i++) {
    const ax = L[i - 1][0], az = L[i - 1][1], dx = L[i][0] - ax, dz = L[i][1] - az, l = dx * dx + dz * dz;
    let t = ((x - ax) * dx + (z - az) * dz) / l; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d = (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2;
    if (d < best) { best = d; out = acc[i - 1] + t * Math.sqrt(l); }
  }
  return out;
}
function lanePoint(lane, s) {
  const L = LANES[lane], { acc, total } = LANE_LEN[lane]; s = Math.max(0, Math.min(total, s));
  for (let i = 1; i < L.length; i++) if (s <= acc[i] || i === L.length - 1) {
    const t = (s - acc[i - 1]) / (acc[i] - acc[i - 1]);
    return { x: L[i - 1][0] + (L[i][0] - L[i - 1][0]) * t, z: L[i - 1][1] + (L[i][1] - L[i - 1][1]) * t };
  }
}

return {HALF,SIZE,BLUE,RED,NEUTRAL,QUADS,LANES,LANE_KEYS,LANE_HW,BASES,BASE_R,FOUNTAINS,FOUNTAIN_R,RIVER_HW,PIT_R,DRAGON_PIT,OVERLORD_PIT,riverOffset,PATHS,PATH_HW,CAMPS,BUSHES,TOWERS,OBSTACLES,segDist,polyDist,riverDist,laneDist,pathDist,baseDist,pitDist,walkSdfExact,walkSdf,cellOf,bushGrid,bushAt,LANE_LEN,laneProgress,lanePoint};
})();
const {EXT,WATER_Y,heightExact,groundY,unitY,shared,groundAtlas,buildTerrain,noiseTexture,Water} = (() => {
/** Splat-mapped terrain (7 PBR layers in texture arrays), river water and waterfalls. */




const EXT = 112, WATER_Y = -0.3;
const lane01 = (x, z) => smooth(0.6, -2.2, laneDist(x, z));

function heightExact(x, z) {
  const m = Math.max(Math.abs(x), Math.abs(z)), rd = riverDist(x, z), t = (x + z) / Math.SQRT2, inside = m < HALF + 4; let h = (fbm(x * 0.35, z * 0.35, 3) - 0.5) * 0.14;
  const dip = smooth(RIVER_HW + 0.8, RIVER_HW - 3, rd), ln = inside ? lane01(x, z) : 0, pit = smooth(-1.2, -3.4, pitDist(x, z));
  h = lerp(h, 0.06, pit); h -= 1.05 * dip * (1 - ln * 0.82) * (1 - pit); const ring = smooth(1, -1.5, pitDist(x, z)) * (1 - pit); h = Math.min(h, lerp(h, -0.8, ring * (1 - ln)));
  const bs = smooth(-0.2, -3.2, baseDist(x, z)); h = lerp(h, 1.05, bs);
  let d = walkSdf(x, z); if (m > HALF - 3.5) d = Math.max(d, m - (HALF - 3.5)); const rv = smooth(RIVER_HW + 2.5, RIVER_HW, rd);
  if (d > 0) {
    let c = 1.9 + fbm(x * 0.12 + 5, z * 0.12, 4) * 2.4 + Math.min(d, 7) * 0.32 + (noise(x * 0.9, z * 0.9) - 0.5) * 0.7; const o = m - HALF;
    if (o > 0) { const south = smooth(40, 78, z), east = smooth(60, 90, x) * 0.35, f = (1 - south) * (1 - east); c += smooth(0, 34, o) * (8 + fbm(x * 0.045, z * 0.045, 5) * 40) * f + o * 0.04; }
    const w = smooth(0.05, 1.7, d); let hh = lerp(h, c, w);
    if (m > HALF - 4 && rv > 0) { if (t < 0) hh = lerp(hh, smooth(-97.5, -100.5, t) * 12 - 0.9, rv * smooth(-112, -100, t) ); else hh = lerp(hh, -1.4, rv); }
    h = hh;
  }
  return h;
}
const HR = 2.5, HN = Math.round(EXT * 2 * HR) + 1; const H = new Float32Array(HN * HN);
for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) H[j * HN + i] = heightExact(i / HR - EXT, j / HR - EXT);
function groundY(x, z) { let u = (x + EXT) * HR, v = (z + EXT) * HR; u = Math.max(0, Math.min(HN - 1.001, u)); v = Math.max(0, Math.min(HN - 1.001, v)); const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * HN + i; return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + HN] * (1 - a) + H[k + HN + 1] * a) * b; }
/** feet height: units wade instead of sinking to the river bed */
const unitY = (x, z) => Math.max(groundY(x, z), WATER_Y - 0.24);

const shared = { cglO: { value: new T.Vector3(0, 0, 0) }, cglS: { value: 1 }, irradiance: {value:null}, lampPower: {value:0}, time: { value: 0 }, wind: { value: 1 }, sunDir: { value: new T.Vector3(0.4, 0.8, 0.3) }, sunCol: { value: new T.Color(1, 0.95, 0.85) }, hero: { value: new T.Vector3(0, -100, 0) }, occ: { value: [0, 1, 2, 3].map(() => new T.Vector4(0, -100, 0, 0)) }, msaa: { value: 1 } };

const FOUND = TOWERS.filter((t) => t.tier < 4);
/** offset to the closest lane tower: drives the circular foundation paving */
function towerOff(x, z) { let b = 1e9, o = [99, 99]; for (const t of FOUND) { const dx = x - t.x, dz = z - t.z, d = dx * dx + dz * dz; if (d < b) { b = d; o = [dx, dz]; } } return o; }
// Ground-only light and contact atlas. Baked once, shared by the shore and the
// terrain. Objects stamp into it before first render, without per-object decals.
function groundAtlas() {
  const size = 1024, data = new Uint8Array(size * size * 4);
  const tex = new T.DataTexture(data, size, size, T.RGBAFormat);
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  // 0 occlusion, 1 beaten footpath, 2 wild ground cover, 3 lantern spill.
  function stamp(x, z, radius, intensity, channel = 0, core = 0) {
    const scale = size / (2 * EXT);
    const cx = (x + EXT) * scale - 0.5, cz = (z + EXT) * scale - 0.5;
    const r = radius * scale;
    for (let j = Math.max(0, Math.ceil(cz - r)); j <= Math.min(size-1, cz + r); j++) {
      for (let i = Math.max(0, Math.ceil(cx - r)); i <= Math.min(size-1, cx + r); i++) {
        const k = (j * size + i) * 4 + channel, d = (i-cx)**2 + (j-cz)**2;
        if (d < r*r) data[k] = Math.max(data[k], 255 * intensity * smooth(1, core, Math.sqrt(d) / r));
      }
    }
  }
  return { data, size, tex, stamp };
}
function controlTextures(atlas) {
  const N = atlas.size, a = new Uint8Array(N * N * 4), b = new Uint8Array(N * N * 4), c = 255;
  // Lane and path geometry have both diagonal symmetries. Noise, props and
  // tower locations remain independent. Cache distances on the folded grid.
  const laneGrid = new Float32Array(N * N / 2).fill(NaN);
  const pathGrid = new Float32Array(laneGrid.length);
  const fields = atlas.data;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / N * EXT * 2 - EXT, z = (j + 0.5) / N * EXT * 2 - EXT, k = (j * N + i) * 4, m = Math.max(Math.abs(x), Math.abs(z)); const n = fbm(x * 0.28, z * 0.28, 4) - 0.5, n2 = fbm(x * 0.09 + 40, z * 0.09, 3) - 0.5, d = m > HALF - 3.5 ? Math.max(walkSdf(x, z), m - HALF + 3.5) : walkSdf(x, z), rd = riverDist(x, z);
    const inn = m < HALF;
    let ld = 99, pd = 99, td2 = 1e5;
    if (inn) {
      const u = Math.abs(x) > Math.abs(z) ? i : j, v = u === i ? j : i;
      const slot = u < N / 2 ? u * N + v : (N-1-u)*N + (N-1-v);
      if (Number.isNaN(laneGrid[slot])) {
        laneGrid[slot] = laneDist(x,z);
        pathGrid[slot] = pathDist(x,z);
      }
      ld = laneGrid[slot]; pd = pathGrid[slot];
      for (const tower of FOUND) {
        const dx = x - tower.x, dz = z - tower.z;
        td2 = Math.min(td2, dx*dx + dz*dz);
      }
    }
    const lane = Math.max(smooth(.24,-1.04,ld+n*1.83), smooth(5, 4.3, Math.sqrt(td2) + n));
    const brick = smooth(1.5, -0.6, ld + n * 4) * (1 - lane);
    const pitD = inn ? pitDist(x,z) : 99;
    const base = inn ? smooth(0.2, -0.5, baseDist(x,z)) : 0, pit = smooth(-1.4, -2.2, pitD);
    let river = smooth(RIVER_HW + 1.4, RIVER_HW - 0.8, rd + n * 2.4) * (1 - lane);
    river = Math.max(river, smooth(0.6, -0.6, pitD) * (1 - pit) * (1 - lane));
    const forest = Math.max(smooth(0.4, -1.2, pd + n * 2.6), smooth(-0.02, 0.2, n2) * 0.9);
    let cliff = smooth(-.19,.68,d+n*.64) * smooth(3.46,1.3,d+n*4.1);
    if (!inn) cliff = Math.max(cliff, smooth(5, 13, groundY(x, z) + n * 10));
    const plaza = d < 0.4 ? Math.max(base,pit) : 0;
    let remaining = 1 - plaza;
    a[k+3] = c * plaza;
    b[k+1] = c * remaining * cliff; remaining *= 1 - cliff;
    a[k+2] = c * remaining * lane; remaining *= 1 - lane;
    b[k+2] = c * remaining * brick; remaining *= 1 - brick;
    b[k] = c * remaining * river; remaining *= 1 - river;
    a[k+1] = c * remaining * forest; a[k] = c * remaining * (1 - forest);
    b[k+3] = fbm(x * 0.055, z * 0.055, 4) * c;

    // A continuous contact band along the foot of each escarpment gives
    // depth even on the shadowless preset. Dust trails join lane and camp.
    fields[k] = c * smooth(-2.5, .31, d + n * .38) * smooth(1.6, .38, d) * (.48 + n * .26);
    fields[k+1] = c * smooth(-.3, -2.8, pd + n * 1.85 + n2 * .85);
    fields[k+2] = c * smooth(-.16, .24, n + n2 * .5);

  }
  return [a, b].map((d) => { const t = new T.DataTexture(d, N, N, T.RGBAFormat); t.wrapS = t.wrapT = T.MirroredRepeatWrapping; t.anisotropy = 4; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; });
}

function buildTerrain(atlas = groundAtlas()) {
  const g = new T.Group(); g.name = 'terrain'; const names = ['grass', 'forest', 'river', 'cliff', 'brick']; const tc = AS.texArray(names.map((n) => n + '_c'), true), tn = AS.texArray(names.map((n) => n + '_n'), false), [ca, cb] = controlTextures(atlas);
  g.userData.materialMask=ca;
  const mat = new T.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uCglO: shared.cglO, uCglS: shared.cglS, tc: { value: tc }, tn: { value: tn }, ca: { value: ca }, cb: { value: cb }, uTime: shared.time, uGround: { value: atlas.tex }, uLamp:shared.lampPower,uRadiance:shared.irradiance,uSun: shared.sunCol });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aux; varying vec3 vW; varying vec3 vN; varying vec4 vX;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vN = normal; vX = aux;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      uniform vec3 uCglO; uniform float uCglS; vec3 cglCamPos(){ return (cameraPosition-uCglO)/uCglS; }
      precision highp sampler2DArray; uniform sampler2DArray tc, tn; uniform sampler2D ca, cb, uGround; uniform float uTime; uniform highp sampler3D uRadiance; uniform float uLamp; uniform vec3 uSun; varying vec3 vW; varying vec3 vN; varying vec4 vX; vec3 gN; float gR;
      // layers: 0 grass, 1 forest floor, 2 lane paving, 3 plaza paving, 4 river bed, 5 cliff, 6 verge. 2 and 3 are laid procedurally so slabs never repeat.
      const int LAY[7] = int[7](0,1,-1,-1,2,3,4); const float SC[7] = float[7](.19,.17,.1,.1,.22,.09,.2); const float KC[7] = float[7](.5,.5,0.,0.,.6,.42,.3);
      const vec3 PAL[7] = vec3[7](vec3(.112,.172,.066),vec3(.085,.132,.062),vec3(.2),vec3(.2),vec3(.15,.168,.16),vec3(.205,.212,.196),vec3(.172,.164,.132));
      float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float wrapI(float i, float n){ return n>1e5?i:mod(i,n); }
      float cellEdge(float i, float r, float n){ return (h21(vec2(wrapI(i,n),r)+3.7)-.5)*.46; }
      /** one dressed slab: xy = distance-to-joint and id hash, zw = direction to the nearest edge */
      vec4 slab(float x, float L, float y, float rh, float n){ float r=floor(y/rh), fy=y-r*rh; x+=n>1e5?h21(vec2(r,5.1))*7.:floor(h21(vec2(r,1.3))*n); float i=floor(x); float e0=cellEdge(i,r,n); if(x-i<e0) i-=1.; else if(x-i>1.+cellEdge(i+1.,r,n)) i+=1.; float a=i+cellEdge(i,r,n), b=i+1.+cellEdge(i+1.,r,n); float dl=(x-a)*L, dr=(b-x)*L, db=rh-fy; vec2 d=vec2(min(dl,dr),min(fy,db)); vec2 s=vec2(dl<dr?-1.:1.,fy<db?-1.:1.); const float c=.13; bool k=d.x<c&&d.y<c; float D=k?c-length(vec2(c)-d):min(d.x,d.y); vec2 g=k?normalize(vec2(c)-d+1e-4)*s:(d.x<d.y?vec2(s.x,0.):vec2(0.,s.y)); return vec4(D,h21(vec2(wrapI(i,n),r)),g); }
      vec4 ringSlab(vec2 o, float rh, float L, out vec2 er){ float R=length(o)+1e-4, th=atan(o.y,o.x)/6.28318+.5, rm=(floor(R/rh)+.5)*rh, n=max(5.,floor(6.28318*rm/L)); vec4 q=slab(th*n,6.28318*R/n,R,rh,n); er=o/R; return q; }
      float line(float d, float w, float aa){ return (1.-smoothstep(max(0.,w-aa),w+aa,abs(d)))*min(1.,2.*w/max(aa,.0001)); }`)
      .replace('#include <map_fragment>', /* glsl */`
      vec2 cuv = (vW.xz+${EXT.toFixed(1)})/${(EXT * 2).toFixed(1)}; vec4 A = texture2D(ca,cuv), B = texture2D(cb,cuv); float W[7]; W[0]=A.r;W[1]=A.g;W[2]=A.b;W[3]=A.a;W[4]=B.r;W[5]=B.g;W[6]=B.b;
      vec3 n0 = normalize(vN); float steep = smoothstep(.82,.62,n0.y); if(steep>0.){ for(int i=0;i<7;i++) W[i]*=1.-steep; W[5]+=steep; }
      bool side = n0.y<.68; vec2 P = side ? (abs(n0.x)>abs(n0.z) ? vec2(vW.z,-vW.y) : vec2(vW.x,-vW.y)) : vW.xz; vec2 dX=dFdx(vW.xz), dY=dFdy(vW.xz); float px=max(length(dX),length(dY)); if(side){ dX=dFdx(abs(n0.x)>abs(n0.z)?vec2(vW.z,-vW.y):vec2(vW.x,-vW.y)); dY=dFdy(abs(n0.x)>abs(n0.z)?vec2(vW.z,-vW.y):vec2(vW.x,-vW.y)); dX=clamp(dX,-.4,.4); dY=clamp(dY,-.4,.4); }
      vec4 groundField = texture2D(uGround,cuv);
      vec3 lampShine=vec3(0.);
      float macro=B.a; vec3 col=vec3(0.), nr=vec3(0.); float sum=0.; float mx=0.; for(int i=0;i<7;i++) mx=max(mx,W[i]); mx-=.17; // layers clearly below the strongest one cannot show: skip them before any texture is read
      for(int i=0;i<7;i++){ if(W[i]<.015||W[i]+.06<mx) continue; float sc=SC[i]; vec3 lc, ln; float w2;
        if(LAY[i]<0){ // dressed stone: rows follow the lane, rings surround towers, plazas and pits
          vec2 q=vW.xz, er=vec2(1.,0.); vec4 S; float tr=vX.w<7.?length(vX.yz):99., edge=0., band=0., inlay=0.; bool mid=abs(q.x+q.y)<14.; float grain=textureGrad(cb,q*.105,dX*.105,dY*.105).a, blot=textureGrad(cb,q*.021+.3,dX*.021,dY*.021).a; q+=(grain-.5)*.07;
          bool court = i==3;
          float springRadius = length(q-vec2(-63.5,63.5)*sign(q.y-q.x));
          bool spring = court && springRadius < 6.7;
          bool bridge = !court && dot(q,q)<20.25;
          float radius = 0.;
          if(court || bridge) {
            bool pit = abs(q.x+q.y)>30.;
            vec2 center = bridge ? vec2(0.) : pit ? vec2(31.)*sign(q.x+q.y) :
              vec2(-1.,1.)*sign(q.y-q.x)*(spring ? 63.5 : 54.);
            vec2 o=q-center;
            radius=length(o);
            S=ringSlab(o,(spring || bridge) ? 1.5 : 1.7,2.5,er);
            edge=smoothstep(15.,19.,radius)*.7;
          }
          else if(tr<4.5){ S=ringSlab(q-vW.xz+vX.yz,1.1,1.7,er); band=step(3.95,tr); inlay=line(tr-3.82,.03,px); edge=.45; }
          else { if(mid){ S=slab((q.x+q.y)*.70711/2.4,2.4,(q.x-q.y)*.70711,1.5,1e6); S.zw=vec2(S.z+S.w,S.z-S.w)*.70711; } else if(abs(q.x)>abs(q.y)) S=slab(q.x/2.4,2.4,q.y,1.5,1e6); else { S=slab(q.y/2.4,2.4,q.x,1.5,1e6); S.zw=S.wz; } edge=smoothstep(-3.2,-.5,vX.x); band=smoothstep(.36+px,.36,abs(vX.x+1.62)); inlay=line(vX.x+2.08,.028,px); }
          if(court||bridge||tr<4.5) S.zw=er*S.w+vec2(-er.y,er.x)*S.z; if(i==2&&tr>=4.5&&band>.5) S.x=min(S.x,.36-abs(vX.x+1.62));
          float w=.024+edge*.014, j=smoothstep(w+px,max(0.,w-px*.5),S.x)*min(1.,w*2.4/max(px,.001)), bev=(1.-smoothstep(w,w+.093,S.x))*(1.-smoothstep(.092,.129,px));
          vec3 st=mix(vec3(.137,.17,.19),vec3(.214,.219,.204),smoothstep(.35,.9,fract(S.y*7.3)))*(1.+(S.y-.5)*.17)*(.9+(grain-.5)*.42+(blot-.5)*.5); st*=1.-band*.22; st*=1.+bev*.32*dot(S.zw,vec2(.5,-.8));
          // Two scales of weathering. Veining stays in local stone, tucked
          // under the hand-cut rim, so broad bands remain easy to read.
          vec2 veinUV=q*mat2(.25,.17,-.12,.48)+S.y*5.6;
          vec3 vein=textureGrad(tc,vec3(veinUV,3.),dX*.35,dY*.35).rgb;
          float grit=dot(vein,vec3(.36,.48,.16));
          float quartz=1.-smoothstep(.0,.065,abs(grain+blot*.37+grit*.19-.72));
          st*=.85+min(.39,grit*1.25)+.082*quartz;
          float etch=line(S.x-.122,.014,px);
          st*=1.-etch*(.034+edge*.11+.086*step(.86,S.y));
          float worn=smoothstep(.36,.5,grain*.6+blot*.4); float crack=0.; if(fract(S.y*13.7)>.84&&px<.05) crack=line(textureGrad(cb,q*.06+floor(S.y*97.)*.37,dX*.06,dY*.06).a-.5,.003,px*.05)*smoothstep(.05,.02,px)*smoothstep(.0,.12,S.x); st*=1.-crack*.28;
          st=mix(st,vec3(.07,.076,.074),j*(.42+edge*.3)); float moss=smoothstep(.56,.7,blot*.75+grain*.3+edge*.24-.06)*(.14+edge*.4+j*.5); st=mix(st,vec3(.13,.16,.098)*(.75+grain*.5),clamp(moss,0.,.6));
          // A bronze key pattern runs along each verge and around tower foundations.
          // The centre remains quiet, avoiding look-alike spell or danger markers.
          vec3 teamSlate = mix(vec3(.038,.085,.109),vec3(.116,.066,.057),smoothstep(-4.,4.,q.x-q.y));
          vec3 bronze = vec3(.52,.337,.126);
          float trace = 0.;
          float seam = 0.;
          if (spring || bridge) {
            float outline = bridge ? 4.2 : 6.16;
            vec3 ink = bridge ? vec3(.068,.104,.122) : teamSlate;
            float t = abs(radius-outline);
            band = 1.-smoothstep(.22,.26+px,t);
            trace = max(line(t-.202,.037,px),line(radius-1.55,.032,px));
            seam = line(radius-2.95,.039,px);
            st = mix(st,ink,bridge?.29:.62);
            st *= 1.-.20*band;
            inlay=0.;
          } else if (court) {
            float t = min(abs(radius-10.1),abs(radius-18.1));
            band = 1.-smoothstep(.42,.45+px,t);
            trace = line(t-.39,.04,px);
            seam = line(radius-13.55,.054,px);
            st *= vec3(.83,.94,1.05) * mix(.9,1.1,smoothstep(9.,13.,radius));
          } else if (tr<4.5) {
            band = 1.-smoothstep(.35,.38+px,abs(tr-3.86));
            trace = line(abs(tr-3.86)-.31,.034,px);
          } else {
            float y = vX.x + 1.63;
            float along = mid ? (q.x-q.y)*.70711 : abs(q.x)>abs(q.y)? q.y : q.x;
            float u = abs(fract(along*.50)-.5)*2.;
            float rhomb = abs(y)+u*.64;
            trace=max(line(abs(y)-.32,.038,px),line(rhomb-.22,.026,px));
            trace=max(trace,line(y+.56,.027,px));
            // Repeated scalloped lotus scroll along the outer edge.
            vec2 petal=vec2((u-.62)*.74,abs(y)*1.18-.06);
            float scroll=abs(length(petal+vec2(0.,.15))-.315);
            trace=max(trace,line(scroll,.019,px)*smoothstep(.11,.30,u));
            float bead=line(abs(y)+u*.58-.087,.037,px);
            trace=max(trace,bead);
            st*=1.-line(abs(y)-.413,.034,px)*.33;
            seam=line(y-.52,.045,px)*smoothstep(.35,.55,u);
            st *= mix(vec3(.83,.94,1.03), vec3(.80,.825,.83),edge);
          }
          float patina = clamp(.64+.33*worn-blot*.12-grain*.04-j*.32,.16,.97);
          if(court || bridge || tr<4.5){
            float arc=abs(fract(atan(er.x,er.y)*3.81972)-.5)*2.;
            float rim=tr<4.5&&!court&&!bridge ? tr-3.86 :
              radius-(spring?6.16:bridge?4.2:radius<14.?10.1:18.1);
            trace=max(trace,line(abs(rim)+arc*.23-.157,.026,px)*band);
            trace=max(trace,line(abs(rim)-.51,.023,px));
          }
          st=mix(st,teamSlate*(.72+grain*.53),band*(.69-j*.24));
          inlay=max(trace,max(seam*.91,inlay*.5))*patina;
          st=mix(st,bronze,inlay); st+=vec3(.015,.052,.042)*band*(1.-trace);
          vec3 micro=textureGrad(tn,vec3(veinUV*1.42,3.),dX*.54,dY*.54).rgb;
          float pools=smoothstep(.38,.59,blot*.63+grain*.29+S.y*.083+grit*.21)*(1.-j);
          float chips=smoothstep(.51,.73,abs(micro.x-.5)+abs(micro.y-.5)+grain*.53);
          // Water gathers in pits below the burnished lip of each stone.
          float glaze=smoothstep(.24,.82,pools+.22*grain)*(1.-bev);
          vec2 grooves=(micro.xy-.5)*(.48-.31*glaze);
          vec2 rippleUV=q*mat2(1.047,.64,-.64,1.047);
          float rseed=h21(floor(rippleUV));
          float rt=fract(uTime*(.83+.47*rseed)+19.*rseed);
          vec2 dr=fract(rippleUV)-.5+(fract(vec2(10.59,33.2)*rseed)-.5)*.37;
          float drlen=length(dr);
          float nrim=line(drlen-.323*rt,.012,max(.005,px*1.27));
          float raindrop=nrim*pow(1.-rt,1.62)*glaze*smoothstep(1.,1.5,uLamp)*step(.72,rseed);
          grooves+=dr*raindrop*.73;
          float strata=sin(grain*21.+grit*7.+q.x*.47+q.y*.86);
          st*=.99+.21*quartz+.23*(S.y-.5)+.45*(grit-.22)-.31*pools+.049*strata;
          st=mix(st,vec3(.015,.027,.046),clamp(.43*j+.37*chips,0.,1.));
          st+=vec3(.14,.121,.099)*line(S.x-.06,.016,px)*(.33+.45*S.y);
          // Lamp streaks in the glaze are visible even outside the screen.
          vec3 eye=normalize(cglCamPos()-vW);
          vec2 path=-eye.xz/max(.36,eye.y)+grooves*2.4;
          vec2 stp=vW.xz+path*2.3;
          vec3 lamp=textureLod(uRadiance,vec3(stp/160.+.5,(vW.y+4.3)/14.),0.).rgb;
          float sheen=.52*pools+.04+.35*band+inlay*.5;
          // Thread the gilding with a travelling pool of coloured light. The
          // verges mirror their faction but the lane centre is reserved for combat.
          float side=mix(0.,1.,smoothstep(-12.,12.,q.x-q.y));
          vec3 silk=mix(vec3(.022,.65,1.15),vec3(1.34,.21,.032),side);
          float theta=length(q)*.64+uTime*1.61;
          float crest=pow(max(0.,.5+.5*cos(theta)),8.);
          float running=crest*(.22+.78*pow(.5+.5*sin(theta*4.),2.));
          float rim=band*(1.-j*.85);
          vec3 streak=silk*(running*(.67*inlay+.106*rim)+.08*rim);
          vec3 gleam=mix(vec3(.23,.122,.035),vec3(.67,.32,.059),crest);
          float sparkle=pow(max(.0,1.-abs(micro.y-.5)*4.),4.)*chips;
          vec3 sky=mix(vec3(.06,.23,.34),vec3(.40,.18,.105),side);
          float glint=clamp(.5+grooves.x*1.82-grooves.y*1.33,0.,1.);
          lampShine+=uLamp*W[i]*(lamp*lamp*sheen*.79+gleam*inlay+streak+
            sky*(glaze*(.028+.22*glint*glint)+raindrop*.46+sparkle*.061));
          st*=mix(vec3(1.),vec3(.56,.72,.79),glaze);
          st*=1.-.24*line(S.x-.109,.026,px)*(.35+.65*edge);
          st+=vec3(.064,.047,.025)*line(S.x-.145,.016,px)*(.2+.8*edge);
          
          lc=st; vec2 gr=vec2(textureGrad(cb,(q+vec2(.06,0.))*.105,dX*.105,dY*.105).a-grain,textureGrad(cb,(q+vec2(0.,.06))*.105,dX*.105,dY*.105).a-grain)*1.5; vec2 nn=S.zw*bev*.45-gr*(1.-j)+grooves; ln=vec3(nn.x*.5+.5,.5-nn.y*.5,.47-inlay*.21+j*.36-band*.095+grain*.067-.323*glaze); w2=max(0.,W[i]-mx); col+=lc*w2; nr+=ln*w2; sum+=w2; continue; }
        float f=float(LAY[i]); vec2 gx=dX*sc*1.7, gy=dY*sc*1.7; vec3 m=textureLod(tc,vec3(.5,.5,f),9.).rgb; vec3 c=textureGrad(tc,vec3(P*sc,f),gx,gy).rgb/m, c2=textureGrad(tc,vec3(P.yx*sc*.23+.37,f),gx.yx*.23,gy.yx*.23).rgb/m; c=mix(c,c2,.42); float lum=dot(c,vec3(.34,.5,.16)); c=mix(vec3(lum),c,.35); c=mix(vec3(1.),c,KC[i]);
        lc=PAL[i]*c; ln=textureGrad(tn,vec3(P*sc,f),dX*sc,dY*sc).rgb; ln.rg=mix(vec2(.5),ln.rg,i==5?.8:.55);
        if(i==0) lc=mix(lc,lc*vec3(1.16,1.04,.82),smoothstep(.5,.72,macro)); else if(i==5){ float mo=smoothstep(.72,.95,n0.y)*smoothstep(.36,.56,macro); lc=mix(lc*mix(vec3(.82,.88,.95),vec3(1.06,1.02,.95),smoothstep(-.5,3.4,vW.y)),vec3(.1,.145,.068),mo*.7); }
        w2=max(0.,W[i]+(W[i]<.97?min(.06,lum*.06)*smoothstep(0.,.25,W[i]):0.)-mx); col+=lc*w2; nr+=ln*w2; sum+=w2; }
      col/=sum; nr/=sum;
      float field = groundField.b;
      float verdure = min(1.,W[0]+W[1]);
      // The upper edge of ledges is softened by moss, the exposed rock picks
      // up cold slate strata. Bands follow world height through projection seams.
      if(W[5]>.03) {
        float grain = textureGrad(cb,vW.xz*.135,dX*.135,dY*.135).a;
        float stratum = fract(vW.y*.82+macro*1.4+field*.22+grain*.37);
        float ledge = mix(smoothstep(.0,.12,stratum)*(1.-smoothstep(.84,1.,stratum)),.87,smoothstep(.12,.45,px));
        vec3 detail=textureGrad(tn,vec3(P*.43,3.),dX*.43,dY*.43).rgb;
        float fissure=smoothstep(.035,.31,abs(detail.y-.5));
        float moss = smoothstep(.42,.85,field*.51+grain*.55+n0.y*.26+fissure*.19);
        nr.xy+=(detail.xy-.5)*.46*W[5];
        col*=1.-.22*fissure*W[5];
        vec3 shale = mix(vec3(.26,.38,.48),vec3(.69,.81,.85),
                         clamp((vW.y*.21+grain*.46-.18),.0,1.));
        shale *= .5+ledge*.56;
        shale = mix(shale,vec3(.28,.61,.33),moss*.88);
        col*=mix(vec3(1.),shale,W[5]);
        nr.b=mix(nr.b,.62,W[5]*(1.-ledge));
      }
      if(verdure>.03){
        vec3 green = mix(vec3(.3,.63,.9),vec3(1.03,1.32,.88),field);
        float path=smoothstep(.18,.97,groundField.g+(.5-field)*.25);
        float tufts=textureGrad(cb,P*.23,dX*.23,dY*.23).a;
        green*=.67+smoothstep(.18,.73,tufts)*.56;
        vec2 b=textureGrad(tn,vec3(P*.54,1.),dX*.54,dY*.54).xy-.5;
        nr.xy+=b*verdure*.235;
        float blades=smoothstep(.38,.76,tufts+b.y*.48)*field;
        green=mix(green,green*vec3(1.32,1.27,.66),blades);
        lampShine+=vec3(.009,.034,.017)*verdure*blades*(.45+uLamp);
        green=mix(green,vec3(1.74,1.24,1.42),smoothstep(.05,.83,path+.34*(tufts-.5))*.75);
        col*=mix(vec3(1.),green,verdure);
      }
      col*=(.74+macro*.49)*(1.-groundField.r*.82);
      float cs0=texture2D(cb,cuv*.55+vec2(.22+.2*sin(uTime*.021),.22+.2*cos(uTime*.017))).a; col*=mix(.73,1.15,smoothstep(.4,.56,cs0));
      float wet = smoothstep(.12,-.22,vW.y)*(1.-steep); col*=1.-wet*.42; nr.b=mix(nr.b,.2,wet*.75);
      if(vW.y<${(WATER_Y - 0.05).toFixed(2)} && max(abs(vW.x),abs(vW.z))<76.){ vec2 q=vW.xz*1.1; float ti=uTime*.7; for(int k=0;k<3;k++){ q+=vec2(sin(q.y*1.7+ti),cos(q.x*1.5-ti*1.1))*.55; } float ca2=pow(max(0.,.5+.5*sin(q.x*1.6)*cos(q.y*1.6)),5.); col+=ca2*vec3(.2,.32,.31)*.35; col*=vec3(.7,.92,.9); }
      diffuseColor.rgb=col; vec2 xy=nr.xy*2.-1.; gN = side ? (abs(n0.x)>abs(n0.z) ? normalize(n0+vec3(0.,xy.y,xy.x)*.9) : normalize(n0+vec3(xy.x,xy.y,0.)*.9)) : normalize(n0+vec3(xy.x,0.,-xy.y)*1.05); gR=nr.b;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 spill=mix(vec3(.07,.34,.52),vec3(.60,.14,.04),step(0.,vW.x-vW.z));
        if(length(vW.xz)<14.) spill=vec3(.62,.32,.08);
        totalEmissiveRadiance+=lampShine+spill*groundField.a*groundField.a*(1.-groundField.r)*mix(.72,.18,smoothstep(.36,.83,uSun.g));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gR*1.25+.04, .08, 1.);').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(gN,0.)).xyz);');
  };
  const CH = 8, step = 0.7, per = Math.round(EXT * 2 / CH / step), st = EXT * 2 / CH / per, e = 0.4;
  for (let cj = 0; cj < CH; cj++) for (let ci = 0; ci < CH; ci++) {
    const pos = [], nor = [], idx = [], aux = [], x0 = -EXT + ci * EXT * 2 / CH, z0 = -EXT + cj * EXT * 2 / CH; for (let j = 0; j <= per; j++) for (let i = 0; i <= per; i++) { const x = x0 + i * st, z = z0 + j * st, n = new T.Vector3(groundY(x - e, z) - groundY(x + e, z), e * 2, groundY(x, z - e) - groundY(x, z + e)).normalize(); pos.push(x, groundY(x, z), z); nor.push(n.x, n.y, n.z); const o = towerOff(x, z); aux.push(Math.max(-8, Math.min(8, laneDist(x, z))), o[0], o[1], Math.hypot(o[0], o[1])); }
    for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) { const a = j * (per + 1) + i; idx.push(a, a + per + 1, a + 1, a + 1, a + per + 1, a + per + 2); }
    const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); G.setAttribute('aux', new T.Float32BufferAttribute(aux, 4)); G.setIndex(idx); G.computeBoundingSphere(); const m = new T.Mesh(G, mat); m.receiveShadow = true; m.castShadow = true; m.renderOrder = 1; /* after everything that can cover it */ m.matrixAutoUpdate = false; g.add(m);
  }
  return g;
}

/* ------------------------------------------------ water ------------------------------------------------ */
function rippleNormals() { // tiling normal map from summed directional waves
  const N = 256, h = new Float32Array(N * N), d = new Uint8Array(N * N * 4), W = []; let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 42; i++) { const f = 2 + Math.floor(r() * r() * 22), a = r() * 6.283; W.push([Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), r() * 6.283, 1 / (f * 0.8 + 1)]); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let v = 0; for (const [a, b, p, k] of W) v += (1 - Math.abs(Math.sin(((a * i + b * j) / N) * Math.PI + p))) * k; h[j * N + i] = v; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = h[j * N + ((i + 1) % N)] - h[j * N + ((i + N - 1) % N)], b = h[((j + 1) % N) * N + i] - h[((j + N - 1) % N) * N + i], k = (j * N + i) * 4; const l = Math.hypot(a * 3, b * 3, 1); d[k] = (-a * 3 / l * 0.5 + 0.5) * 255; d[k + 1] = (-b * 3 / l * 0.5 + 0.5) * 255; d[k + 2] = (1 / l) * 255; d[k + 3] = 255; }
  const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
function noiseTexture(N = 256) { const d = new Uint8Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = (j * N + i) * 4; const w = (f, o) => { const u = i / N * f, v = j / N * f; const mix = (a, b, t) => a + (b - a) * t, fx = smooth(0, 1, i / N), fy = smooth(0, 1, j / N); return mix(mix(fbm(u + o, v + o, 4), fbm(u + o - f, v + o, 4), fx), mix(fbm(u + o, v + o - f, 4), fbm(u + o - f, v + o - f, 4), fx), fy); }; d[k] = w(6, 3) * 255; d[k + 1] = w(12, 31) * 255; d[k + 2] = w(24, 77) * 255; d[k + 3] = 255; } const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }

class Water {
  constructor(noiseTex, atlas = groundAtlas()) {
    this.group = new T.Group(); const N = 560, h = new Uint8Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const y = groundY((i + 0.5) / N * EXT * 2 - EXT, (j + 0.5) / N * EXT * 2 - EXT); h[(j * N + i) * 4] = Math.max(0, Math.min(255, (y + 2) / 2.5 * 255)); // Store a second height range for projected bank reflections.
      h[(j*N+i)*4+1]=Math.min(255,Math.max(0,(y-WATER_Y)*32));
      h[(j * N + i) * 4 + 3] = 255; } const ht = new T.DataTexture(h, N, N); ht.magFilter = ht.minFilter = T.LinearFilter; ht.needsUpdate = true;
    this.cubeRT = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); this.ripples = Array.from({ length: 16 }, () => new T.Vector4(0, 0, -99, 0)); this.ri = 0;
    this.mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uCglO:shared.cglO, uCglS:shared.cglS, uRadiance:shared.irradiance,uLamp:shared.lampPower,time: shared.time, sunDir: shared.sunDir, sunCol: shared.sunCol, hm: { value: ht }, contact: { value: atlas.tex }, nm: { value: rippleNormals() }, ns: { value: noiseTex }, env: { value: this.cubeRT.texture }, deep: { value: new T.Color(0.022, 0.15, 0.2) }, shal: { value: new T.Color(0.13, 0.42, 0.4) }, rip: { value: this.ripples }, refl: { value: 1 } },
      vertexShader: `varying vec3 vW; uniform vec3 uCglO; uniform float uCglS; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=(w.xyz-uCglO)/uCglS; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */`varying vec3 vW; uniform vec3 uCglO; uniform float uCglS; vec3 cglCamPos(){ return (cameraPosition-uCglO)/uCglS; } uniform highp sampler3D uRadiance;uniform float uLamp;uniform sampler2D hm,nm,ns,contact; uniform samplerCube env; uniform float time,refl; uniform vec3 sunDir,sunCol,deep,shal; uniform vec4 rip[16];
        void main(){ vec2 uv=(vW.xz+${EXT.toFixed(1)})/${(EXT * 2).toFixed(1)}; float b=texture2D(hm,uv).r*2.5-2.; float dep=${WATER_Y.toFixed(2)}-b; if(dep<.005) discard;
          vec2 fl=normalize(vec2(1.,1.)); vec2 p=vW.xz; vec3 n1=texture2D(nm,p*.085-fl*time*.035).xyz*2.-1., n2=texture2D(nm,p.yx*.17+vec2(.3,-.2)*time*.06-fl*time*.02).xyz*2.-1., n3=texture2D(nm,p*.4-fl*time*.1).xyz*2.-1.; vec2 nn=(n1.xy*.5+n2.xy*.35+n3.xy*.22)*.55;
          float rf=0.; for(int i=0;i<16;i++){ float a=time-rip[i].z; if(a>0.&&a<1.6){ vec2 d=p-rip[i].xy; float l=length(d), r=a*2.6*rip[i].w, w=exp(-(l-r)*(l-r)*10.24)*(1.-a/1.6); nn+=d/(l+.01)*w*.55; rf+=w*.5; } }
          vec3 N=normalize(vec3(nn.x,1.,nn.y)); vec3 V=normalize(cglCamPos()-vW); float F=.03+.97*pow(max(0.,1.-max(dot(N,V),0.)),4.); vec3 R=reflect(-V,N); R.y=abs(R.y); vec3 sky=textureLod(env,R,1.65).rgb;
          sky/=1.+.21*max(sky.r,max(sky.g,sky.b));
          // Parallax from the reflected ray crossing the far cliff and
          // tree contact atlas. No additional scene pass or depth copy.
          vec2 slope=R.xz/max(.4,R.y);
          vec2 offsetUV=uv+(slope*2.7+nn*.65)/224.;
          float shore=texture2D(hm,offsetUV).g;
          vec4 roots=texture2D(contact,offsetUV);
          float silhouette=smoothstep(.08,.41,shore+roots.r*.28);
          float farShore=texture2D(hm,uv+slope*4.4/224.).g;
          silhouette=max(silhouette,.71*smoothstep(.24,.56,farShore));
          sky=mix(sky,vec3(.023,.112,.105)*(.46+roots.b),silhouette); float a=1.-exp(-dep*3.4); vec3 body=mix(shal,deep,smoothstep(.1,.75,dep+nn.x*.2)); vec3 HV=normalize(V+sunDir); float sp=pow(max(dot(N,HV),0.),636.)*1.23+pow(max(dot(N,HV),0.),94.)*.115;
          float L=max(.15,dot(sunCol,vec3(.33))); vec4 bank=texture2D(contact,uv);
          float flow = texture2D(ns,p*.055-fl*time*.012).r;
          vec3 bodyDeep = mix(deep*vec3(.33,.74,1.08),shal*vec3(.40,.92,.94),smoothstep(.32,.78,flow)*.56);
          body = mix(shal,bodyDeep,smoothstep(.04,.83,dep+nn.x*.27));
          vec3 c=body*L*(.75+nn.y*.81)+sky*(.103+F)*refl*1.11+sunCol*sp;
          vec3 lantern=textureLod(uRadiance,vec3(.5+(vW.xz+slope*2.8+nn*1.1)/160.,.33),0.).rgb;
          c+=lantern*lantern*uLamp*(.26+F+nn.x*.62)*refl;
          c*=1.-bank.r*.86;
          c*=1.-silhouette*.39;
          vec2 ray=vec2(p.x*.61,p.y*2.6)+vec2(-time*.135,time*.032);
          float drifts=texture2D(ns,ray*.104+nn*.042).g;
          float glint=smoothstep(.72,.94,drifts+dot(nn,vec2(.31,.29))*.97);
          c+=glint*vec3(.79,.88,.82)*sunCol*(1.-silhouette)*1.14;
          // Two advected fields fold into a drifting lattice. Only the
          // intersections light up. Keep still pools dark under the trees.
          vec2 stream=vec2(dot(p,vec2(.707)),dot(p,vec2(.707,-.707)));
          vec2 tide=stream*vec2(.078,.154)+nn*.042;
          vec2 cr=texture2D(ns,tide+vec2(-.048,.02)*time).rg;
          vec2 cr2=texture2D(ns,tide.yx*.76+cr*.31+vec2(.024,-.03)*time).bg;
          vec2 cells=abs(cr-cr2);
          float edge=min(cells.x,cells.y);
          float web=(1.-smoothstep(.0,.037,edge))*(.39+.61*flow);
          float crestLight=sin(2.1*stream.y+4.4*flow+cr.g*2.+time*.68);
          float glow=smoothstep(.53,1.,crestLight);
          vec3 ribbon=mix(vec3(.028,.063,.32),vec3(.015,.85,1.05),glow);
          float current=smoothstep(.45,.95,uLamp)*(1.-.68*bank.r)*(1.-.55*silhouette);
          c+=current*(ribbon*(.056+.12*glow+web*.38)+vec3(.68,.42,.1)*web*glint*2.);
          c+=current*vec3(.112,.66,.73)*(1.-smoothstep(.05,.42,dep))*(.42+.44*glow);
          c+=vec3(.012,.092,.085)*(1.-smoothstep(.1,.72,dep))*L;
          c+=vec3(.48,.23,.06)*bank.a*bank.a*(.62+nn.x); float fn=texture2D(ns,p*.16-fl*time*.05).g, fn2=texture2D(ns,p*.4+time*.04).b; float foam=smoothstep(.175,.02,dep+(fn-.5)*.32)*smoothstep(.32,.69,fn2+.08);
          float crest=dep+.11*sin(time*1.18+p.x*.68)+.25*(fn-.5);
          foam+=.51*(1.-smoothstep(.0,.044,abs(crest-.28)))*smoothstep(.3,.62,fn2);
          c+=vec3(.05,.19,.15)*L*pow(max(0.,sin(flow*23.+fn*11.+fn2*6.+time*.56)),9.)*.37; foam+=smoothstep(.62,.78,fn)*smoothstep(.5,.7,fn2)*.28; foam=min(1.,foam*.77*(1.-bank.r)+rf*.6); c=mix(c,vec3(.92,1.,1.)*L*.95,foam*.8); gl_FragColor=vec4(c,clamp(a*.755+F*.5+foam*.6+sp,0.,1.)*smoothstep(.005,.06,dep)); }` });
    const pos = [], idx = []; const n = 120; for (let i = 0; i <= n; i++) { const t = -99.5 + (i / n) * 206, pw = 8.6 + 6 * Math.max(smooth(16, 9, Math.abs(Math.abs(t) - 43.8)), t > 92 ? smooth(92, 106, t) * 8 : 0), o = riverOffset(t); for (const s of [-pw, 0, pw]) { const q = s + o; pos.push((t + q) / Math.SQRT2, WATER_Y, (t - q) / Math.SQRT2); } } for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeBoundingSphere(); this.mesh = new T.Mesh(g, this.mat); this.mat.side = T.DoubleSide; this.mesh.renderOrder = 1; this.group.add(this.mesh);
    this.fallMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { time: shared.time, ns: { value: noiseTex }, sunCol: shared.sunCol, k: { value: 1 } }, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */`varying vec2 vUv; uniform sampler2D ns; uniform float time; uniform vec3 sunCol; void main(){ vec2 u=vUv; float v=u.y; float a=texture2D(ns,vec2(u.x*1.6,v*.35+time*.42)).r, b=texture2D(ns,vec2(u.x*4.2+.3,v*.5+time*.75)).g, c=texture2D(ns,vec2(u.x*9.,v*.8+time*1.1)).b; float s=smoothstep(.3,.72,a*.45+b*.35+c*.28); float e=smoothstep(0.,.12,u.x+(a-.5)*.12)*smoothstep(1.,.88,u.x+(b-.5)*.12); vec3 col=mix(vec3(.16,.5,.58),vec3(.95,1.,1.),s); col=mix(col,vec3(1.),smoothstep(.16,0.,v)*.7); float L=max(.22,dot(sunCol,vec3(.33))); gl_FragColor=vec4(col*L*1.05,e*(.62+s*.38)*smoothstep(0.,.03,v)); }` });
    this.addFall(-70.2, -70.2, 10.2, 12.6, Math.PI * 0.25, -0.8); // the river source
  }
  addFall(x, z, w, h, rot, y0, depth = 2.4) { const g = new T.PlaneGeometry(w, h, 10, 18), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = (p.getY(i) + h / 2) / h, u = p.getX(i) / w; p.setZ(i, Math.pow(Math.max(0, 1 - v), 0.45) * depth - Math.abs(u) * 0.8 + Math.sin(u * 14) * 0.12); p.setY(i, v * h); } const m = new T.Mesh(g, this.fallMat); m.position.set(x, y0, z); m.rotation.y = rot; m.renderOrder = 2; this.group.add(m); return m; }
  ripple(x, z, s = 1) { const r = this.ripples[this.ri = (this.ri + 1) % 16]; r.set(x, z, shared.time.value, s); }
  capture(renderer, scene) { this.group.visible = false; const c = new T.CubeCamera(0.5, 400, this.cubeRT); c.position.set(0, 2.2, 0); c.update(renderer, scene); this.group.visible = true; }
}

return {EXT,WATER_Y,heightExact,groundY,unitY,shared,groundAtlas,buildTerrain,noiseTexture,Water};
})();
var __cglOcclude;
const {finish,lanternLight,shade} = (() => {
/** Surface relief for architecture. These run inside the existing packed
 * normal/roughness PBR pass, so shadowing and occlusion still apply.
 * Author-space UV tags distinguish roof sheets from trim and silk lamps
 * from solid glints within the same draw call. All source maps repeat. */


const relief = {
  // Glazed half-round tiles. The vertical lip catches light on one side
  // and casts a narrow contact shadow on the next course.
  roof: /* glsl */`
    vec2 pitch = vec2((vMapUv.x-128.)*5.35,vMapUv.y*4.15);
    vec2 du = fwidth(pitch);
    float tile = step(100.,vMapUv.x)*(1.-smoothstep(.21,.62,max(du.x,du.y)));
    vec2 p = fract(pitch);
    float rib = cos(6.283185*p.x);
    float roll = .5+.5*rib;
    float lip = 1.-smoothstep(.025,.1,abs(p.y-.905));
    float seam = 1.-smoothstep(.015,.18,p.y);
    float trough = 1.-smoothstep(.02,.13,abs(p.x-.5));
    float mottling = fract(dot(floor(pitch),vec2(.618,.414)));
    diffuseColor.rgb *= mix(vec3(1.), vec3(.93,1.05,1.12)*
      (.73+.47*roll+.22*mottling+.42*lip-.43*seam-.30*trough),tile);
    bevel = tile * vec2(.46*sin(6.283185*p.x), .36*lip-.27*seam);
    polish = tile * (.12+.11*roll-.14*seam);`,
  // Staggered ashlar, recessed mortar and cool stains below the joint.
  stone: /* glsl */`
    vec2 courses = vMapUv*vec2(3.,6.);
    vec2 fw = fwidth(courses);
    float lod = 1.-smoothstep(.17,.51,max(fw.x,fw.y));
    courses.x += .5*mod(floor(courses.y),2.);
    vec2 center = fract(courses)-.5;
    vec2 d = (.5-abs(center))*vec2(1.,.5);
    float edge = min(d.x,d.y)+.008*(grain-1.);
    float grout = (1.-smoothstep(.004,.021,edge))*lod;
    float block = fract(dot(floor(courses),vec2(.731,.389)));
    diffuseColor.rgb *= (1.+.19*lod*(block-.5)-.63*grout);
    diffuseColor.rgb *= mix(vec3(1.),vec3(.54,.74,.62),
      .78*smoothstep(.99,1.55,stain+.16*grain)*lod*(1.-smoothstep(.02,.21,edge)));
    bevel = .53*lod*sign(center)*(1.-smoothstep(vec2(.005),vec2(.031),d));`,
  // Overlapping arcs in the enamel, with a double gold wire inlay.
  glaze: /* glsl */`
    vec2 p = vMapUv*vec2(6.1,9.4);
    float lod = 1.-smoothstep(.08,.32,max(fwidth(p.x),fwidth(p.y)));
    p.x += .5*mod(floor(p.y),2.);
    vec2 q = fract(p)-vec2(.5,0.);
    q.y *= .71;
    float curve = length(q)-.50;
    float wire = smoothstep(.0,.078,q.y)*(1.-smoothstep(.016,.049,min(abs(curve),abs(curve+.108))));
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.89,.52,.155),.72*wire*lod);
    bevel = lod*.24*wire*q;
    polish = .078;`,
  metal: /* glsl */`
    float oxide = smoothstep(1.12,1.89,stain*.81+grain*.32);
    diffuseColor.rgb *= mix(vec3(1.13,1.053,.97),vec3(.45,.74,.79),oxide);
    polish = .079-.19*oxide;`,
  wood: /* glsl */`
    float veins = vMapUv.x*78.+1.36*grain+.94*stain;
    float detail = 1.-smoothstep(.15,.48,fwidth(vMapUv.x)*78.);
    float fibre = sin(6.283185*veins);
    diffuseColor.rgb *= mix(vec3(1.), vec3(1.13,1.032,.88)*(.96+.166*fibre),detail);
    bevel.x = .06*detail*fibre;
    polish = .072-.036*fibre*detail;`,
};

function finish(set, color, options = {}) {
  const ref = { marble:.34, metal:.032, roof:.123, wood:.031 }[set];
  const art = set === 'marble' ? (options.metalness ? 'glaze' : 'stone') : set;
  const material = AS.pbr(set, {vertexColors:true,color,...options});
  const pack = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'arch-relief-' + art;
  material.onBeforeCompile = (shader,renderer) => {
    pack.call(material,shader,renderer);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', /* glsl */`
        float stain = dot(texture2D(map,vMapUv).rgb,vec3(.33,.5,.17))/${ref};
        float grain = dot(texture2D(map,vMapUv*3.17).rgb,vec3(.32,.52,.16))/${ref};
        diffuseColor.rgb *= clamp(.44+.415*stain+.145*grain,.51,1.48);
        vec2 bevel = vec2(0.);
        float polish = 0.;
        ${relief[art]}`)
      .replace('mapN.xy *= normalScale;', 'mapN.xy = mapN.xy * normalScale + bevel;')
      .replace('#include <metalnessmap_fragment>', `
        roughnessFactor = clamp(roughnessFactor-polish,.15,1.);
        #include <metalnessmap_fragment>`);
  };
  return material;
}

// Lamp and casement masks share the emissive geometry batch. Store the
// number of lacquer ribs in the U span. A high offset flags a flat sash.
function shade(B,key,geo,matrix,panels=6,window=false) {
  const uv=geo.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setX(i,(window?192:128)+panels*uv.getX(i));
  B.add(key,geo,matrix,0xffffff,true);
}

function lanternLight(options) {
  const mat=new T.MeshStandardMaterial({ vertexColors:true,...options });
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLantern;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLantern=uv;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLantern;')
      .replace('#include <emissivemap_fragment>', /* glsl */`
        vec2 fw = fwidth(vLantern);
        if(vLantern.x > 100.) {
          bool sash = vLantern.x>180.;
          vec2 q = vec2(fract(vLantern.x)-.5,vLantern.y-.5);
          float lod = 1.-smoothstep(.13,.48,max(fw.x,fw.y*4.));
          float bars = smoothstep(.422,.475,abs(q.x));
          float bands = abs(q.y)-.357;
          float gold = 1.-smoothstep(.017,.034,abs(bands));
          float crest = abs(q.x*.35)+abs(q.y);
          float piping = 1.-smoothstep(.016,.034,abs(crest-.104));
          if(sash) {
            float diamonds = abs(q.x)+abs(fract(q.y*3.+.5)-.5);
            piping = 1.-smoothstep(.035,.09,abs(diamonds-.5));
          }
          float shade = max(max(bars,piping),gold);
          float light = 1.-smoothstep(.06,.52,abs(q.y));
          vec3 silk = mix(vec3(.46,.21,.12),vec3(1.83,1.53,1.2),light);
          totalEmissiveRadiance *= mix(silk,vec3(.047,.023,.014),shade*lod);
          diffuseColor.rgb += vec3(.6,.31,.09)*max(gold,piping)*lod;
        }
      `);
  };
  return mat;
}

return {finish,lanternLight,shade};
})();
const {crystalMat,aureole,mats,fadeMats,Batch,place,mul,box,lathe,cyl,prism,tube,crystalGeo,roof,bracket,octRoof,column,dragonColumn,lantern,steps,railing,hall,pagoda,arch,bridge,towerGeometry,rubbleGeometry,crystalBase} = (() => {
/** Procedural Eastern-fantasy architecture. Parts are collected per material, then merged into few draw calls. */







/** A polished double-point cut with thin rim highlights and a refracted,
 * moving centre. UVs follow the facets even in merged world-space batches. */
function crystalMat(color, emissive = 1.2) {
  const m = new T.MeshPhysicalMaterial({
    color, roughness: .145, metalness: .07, emissive: color, emissiveIntensity: emissive,
    clearcoat: .89, clearcoatRoughness: .092, flatShading: true, envMapIntensity: 1.24
  });
  m.onBeforeCompile = s => {
    s.uniforms.uTime = shared.time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vJewel;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvJewel=uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vJewel; uniform float uTime;')
      .replace('#include <emissivemap_fragment>', `
        vec3 V = normalize(vViewPosition);
        float grazing = 1.-abs(dot(V,normal));
        vec3 internal = refract(-V,normal,.66);
        float x = vJewel.x, y = vJewel.y;
        float edge = min(fract(x),1.-fract(x));
        float width = clamp(fwidth(x),.007,.15);
        float rim = (1.-smoothstep(.0,.013+width,edge))*min(1.,.036/width);
        float path = x + internal.x*1.6 + internal.y*y + y*.98;
        float shard = abs(2.*fract(path*.93+y*.55)-1.);
        float wave = sin(path*4.75-y*8.2+.9*sin(y*10.+uTime*.65));
        float heart = max(0.,1.-abs(y-.48)*2.32);
        float ray = pow(max(0.,1.-shard),6.)*heart;
        float glint = smoothstep(.88,1.,sin(9.*y-uTime*1.47+internal.x*4.));
        vec3 light = mix(emissive,vec3(.97,.99,1.),.43);
        float flare = pow(grazing,2.4)+rim*.61;
        diffuseColor.rgb *= .075+.20*shard;
        totalEmissiveRadiance =
           emissive*(.078+.20*wave*wave+heart*(.29+.85*shard)+y*y*.49)
         + light*(flare*.70+ray*.89+pow(heart,6.)*.18+.26*glint*shard)
         + vec3(.97,.89,.76)*rim*glint*1.42;
      `);
  };
  return m;
}

function glowTexture() {
  const n=64, pixels=new Uint8Array(n*n*4);
  for(let j=0;j<n;j++) for(let i=0;i<n;i++){
    const r=Math.hypot((i+.5)/n-.5,(j+.5)/n-.5)*2;
    const w=Math.pow(Math.max(0,1-r),2)*(.35+.64*Math.exp(-12*r*r));
    const k=(j*n+i)*4;
    pixels[k]=pixels[k+1]=pixels[k+2]=w*255; pixels[k+3]=255;
  }
  const tex=new T.DataTexture(pixels,n,n);
  tex.minFilter=tex.magFilter=T.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}
const lightPlane = new T.PlaneGeometry(1,1).rotateX(-.87);
function aureole(B,m,tone,size) {
  const tint = tone==='glowB' ? 0x38d9ff : tone==='glowR' ? 0xff622e : 0xffb756;
  B.add('glowAura',lightPlane,mul(m,place(0,.04,.045,0,size)),tint,true);
}
let M = null, MO = null;
const rgb = (r, g, b) => new T.Color().setRGB(r, g, b);
/** one restrained palette for every structure: cool grey stone, aged brass, deep team lacquer, crystal */
function make() { return {
    glowAura: new T.MeshBasicMaterial({ map: glowTexture(), vertexColors:true, transparent:true, depthWrite:false, depthTest:true, blending:T.AdditiveBlending, side:T.DoubleSide, opacity:.79 }),
    blueGlaze: finish('marble',0x14677a,{roughness:.24,metalness:.26,ns:.75}),
    redGlaze: finish('marble',0x983626,{roughness:.28,metalness:.21,ns:.75}),
    jade: finish('marble',0x71b8b3,{roughness:.32,metalness:.17,ns:.42}),
    marble: AS.pbr('marble', { vertexColors: true, color: rgb(0.66, 0.87, 1.5) }), stone: finish('marble', 0x919ea9, {roughness:.79}), block: AS.pbr('block', { vertexColors: true, color: rgb(1.15, 1.55, 2.4) }), sand: AS.pbr('sand', { vertexColors: true, color: rgb(1.3, 1.62, 2.6) }), brick: AS.pbr('brick', { vertexColors: true }),
    gold: finish('metal', 0xeeb967, { metalness: .78, roughness: .34, ns: .26 }), bronze: finish('metal', 0x8f7350, { metalness: 0.65, roughness: 0.75, ns: 0.5 }),
    lacquer: finish('wood', 0x7e3228, { roughness: 0.6, ns: 0.5 }), wood: finish('wood',0x9a6243,{roughness:.74,ns:.82}), bark: AS.pbr('bark', { vertexColors: true }),
    roofB: finish('roof', 0x14516a, { roughness: .48, metalness: 0.08 }), roofR: finish('roof', 0x832b26, { roughness: .50, metalness: 0.08 }), roofG: finish('roof', 0x417570, { roughness: .47, metalness: 0.08 }),
    crysB: crystalMat(0x007fce, 1.31), crysR: crystalMat(0xe52b16, 1.42), crysV: crystalMat(0x7a4ce0, 0.9), crysG: crystalMat(0x34c090, 0.7),
    glowB: lanternLight({ color: 0x0a2a33, emissive: 0x4fd0ee, emissiveIntensity: 1.5 }), glowR: lanternLight({ color: 0x330a06, emissive: 0xff6a3c, emissiveIntensity: 1.5 }), glowG: lanternLight({ color: 0x332408, emissive: 0xffc27a, emissiveIntensity: 1.15 }),
  }; }
const mats = () => (M ??= make());
/** the same palette with the see-through treatment, for lane towers and base crystals */
const fadeMats = () => { if (!MO) { MO = make(); for (const k in MO) __cglOcclude(MO[k], k, 0.3); } return MO; };
const _c = new T.Color();
const UVS = { marble: 0.28, block: 0.3, sand: 0.28, brick: 0.3, gold: 0.5, bronze: 0.5, lacquer: 0.5, wood: 0.5, bark: 0.4 };

class Batch {
  constructor(chunk = 0) { this.parts = new Map(); this.chunk = chunk; }
  /** matKey, geometry, matrix|[x,y,z,ry,s], tint */
  add(key, geo, mtx = null, tint = 0xffffff, keepUv = false) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n); const m = mtx instanceof T.Matrix4 ? mtx : mtx ? place(...mtx) : null; if (m) { g.applyMatrix4(m); if (m.determinant() < 0) flip(g); }
    const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3); _c.set(tint); for (let i = 0; i < p.count; i++) { c[i * 3] = _c.r; c[i * 3 + 1] = _c.g; c[i * 3 + 2] = _c.b; } g.setAttribute('color', new T.BufferAttribute(c, 3));
    if ((!keepUv && !key.startsWith("crys")) || !g.attributes.uv) { const uv = new Float32Array(p.count * 2), s = UVS[key] || 0.3; for (let i = 0; i < p.count; i += 3) { const ax = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2)), ay = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2)), az = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2)); for (let k = i; k < i + 3; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); uv[k * 2] = (ay > ax && ay > az ? x : ax > az ? z : x) * s; uv[k * 2 + 1] = (ay > ax && ay > az ? z : y) * s; } } g.setAttribute('uv', new T.BufferAttribute(uv, 2)); }
    let ck = ''; if (this.chunk) { g.computeBoundingBox(); const b = g.boundingBox; ck = '|' + Math.floor((b.min.x + b.max.x) / 2 / this.chunk) + ',' + Math.floor((b.min.z + b.max.z) / 2 / this.chunk); }
    const k = key + ck; if (!this.parts.has(k)) this.parts.set(k, []); this.parts.get(k).push(g); return this;
  }
  build({ cast = true, recv = true, fade = false } = {}) { const G = new T.Group(), mt = fade ? fadeMats() : mats(); for (const [k, L] of this.parts) { const g = U.mergeGeometries(L, false); g.computeBoundingSphere(); const m = new T.Mesh(g, mt[k.split('|')[0]]); m.castShadow = cast && !k.startsWith('glow'); m.receiveShadow = recv; m.matrixAutoUpdate = false; G.add(m); } this.parts.clear(); return G; }
}
function flip(g) { for (const k of Object.keys(g.attributes)) { const a = g.attributes[k], s = a.itemSize, d = a.array; for (let i = 0; i < a.count; i += 3) for (let q = 0; q < s; q++) { const t = d[i * s + q]; d[i * s + q] = d[(i + 2) * s + q]; d[(i + 2) * s + q] = t; } } }
const _q = new T.Quaternion(), _e = new T.Euler();
function place(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) { const v = Array.isArray(s) ? new T.Vector3(...s) : new T.Vector3(s, s, s); return new T.Matrix4().compose(new T.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), v); }
const mul = (a, ...b) => b.reduce((m, q) => m.clone().multiply(q), a);

// Skip the nine-fold geometry cost for subpixel bevels on thin filigree.
const box = (w, h, d, r = 0.04) => r < .024 ? new T.BoxGeometry(w,h,d) : new U.RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.2, h / 2.2, d / 2.2));
const lathe = (pts, n = 20) => new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), n);
const cyl = (a, b, h, n = 14) => new T.CylinderGeometry(a, b, h, n);
function prism(n, r0, r1, h, rot = 0) { const g = new T.CylinderGeometry(r1, r0, h, n, 1); g.rotateY(rot); const q = g.toNonIndexed(); q.computeVertexNormals(); return q; }
function tube(pts, r, seg = 24, rad = 6, taper = null) { const c = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))); const g = new T.TubeGeometry(c, seg, r, rad); if (taper) { const p = g.attributes.position; for (let i = 0; i <= seg; i++) { const o = c.getPointAt(i / seg), k = taper(i / seg); for (let j = 0; j <= rad; j++) { const q = i * (rad + 1) + j; p.setXYZ(q, o.x + (p.getX(q) - o.x) * k, o.y + (p.getY(q) - o.y) * k, o.z + (p.getZ(q) - o.z) * k); } } g.computeVertexNormals(); } return g; }
function crystalGeo(r,h,n=6,tip=.32) {
  const p=1-tip;
  const rings=[[0,0],[.43,.10],[.94,.32],[1,.365],[.92,p],[.84,p+.042],[.16,.955],[0,1]];
  const g=lathe(rings.map(([x,y])=>[x*r,y*h]),n);
  const uv=g.attributes.uv, pos=g.attributes.position;
  for(let i=0;i<pos.count;i++){
    const j=i%rings.length, ang=(j===1 ? .3 : j===3 ? -.125 : j===4 ? .245 : j===6 ? -.23 : 0)*6/n;
    const x=pos.getX(i), z=pos.getZ(i);
    pos.setXYZ(i,x*Math.cos(ang)+z*Math.sin(ang),pos.getY(i),z*Math.cos(ang)-x*Math.sin(ang));
    uv.setXY(i,uv.getX(i)*n,rings[j][1]);
  }
  const jewel=g.toNonIndexed();
  jewel.computeVertexNormals();
  return jewel;
}

/** Curved hipped roof with corrugated tiles, upturned corners and gold ridges. Origin at eave height. */
function roof(B, m, w, d, h, { key = 'roofB', over = 0, ridge = 0.35, up = 0.55, gold = 'gold', tint = 0xffffff } = {}) {
  w += over; d += over; const rw = Math.max(0.05, w * ridge), prof = (v) => 1 - Math.pow(v, 0.62); // concave sweep
  const surf = (uLen0, uLen1, depth0, depth1, rot, half) => { const nu = Math.max(10, Math.round(uLen1 / 0.17)), nv = 7, pos = [], uv = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = j / nv, u = (i / nu) * 2 - 1, L = (uLen0 + (uLen1 - uLen0) * v) / 2, cu = Math.pow(Math.abs(u), 5) * v * v * up, tile = Math.abs(Math.sin((i / nu) * Math.PI * nu * 0.5)) * 0.055; pos.push(u * L * (1 + cu * 0.05), h * prof(v) + cu + tile, depth0 + (depth1 - depth0) * v + cu * 0.2); uv.push(128 + u * L * 0.55, v * Math.hypot(h, depth1 - depth0) * 0.55); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; idx.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); B.add(key, g, mul(m, place(0, 0, 0, rot)), tint, true); };
  surf(rw, w, 0, d / 2, 0); surf(rw, w, 0, d / 2, Math.PI); surf(0.02, d, rw / 2, w / 2, Math.PI / 2); surf(0.02, d, rw / 2, w / 2, -Math.PI / 2);
  for(const yaw of [0,Math.PI,Math.PI*.5,-Math.PI*.5]){
    const xLen=yaw===0||yaw===Math.PI?w:d, zLen=xLen===w?d:w;
    const rim=[];
    for(let j=0;j<=12;j++){
      const u=1-j/6,y=Math.pow(Math.abs(u),5)*up;
      rim.push([u*xLen*.5*(1+.05*y),y,zLen*.5+y*.2]);
    }
    roofSoffit(B,'wood',rim,mul(m,place(0,0,0,yaw)));
  }
  B.add('wood', box(w * 0.94, 0.1, d * 0.94,.017), mul(m, place(0, -0.05, 0)), 0xb26852);
  B.add(gold, tube([[-rw / 2 - 0.25, h + 0.3, 0], [-rw / 2, h + 0.08, 0], [0, h + 0.03, 0], [rw / 2, h + 0.08, 0], [rw / 2 + 0.25, h + 0.3, 0]], 0.085, 14, 6), m);
  for (const sx of [1, -1]) for (const sz of [1, -1]) { const P = []; for (let i = 0; i <= 6; i++) { const v = i / 6; P.push([sx * (rw / 2 + (w / 2 - rw / 2) * v), h * prof(v) + 0.07 + v * v * up, sz * (d / 2) * v]); } P.push([sx * (w / 2 + 0.22), up + 0.36, sz * (d / 2 + 0.22)]); B.add(gold, tube(P, 0.075, 14, 5, (t) => 1.15 - t * 0.5), m); }
}
/** Interlocking dougong brackets, a finial and hanging lamp. Local +Z
 * points out, origin at the base of the eave on the supporting column. */
function bracket(B,m,key='roofG',glow='glowG',lamp=true) {
  const at=(...v)=>mul(m,place(...v));
  B.add(key,box(.33,.18,.33,.01),at(0,-.59,.02),0x9d9191);
  B.add('gold',box(.48,.067,.43,.01),at(0,-.471,.073));
  B.add(key,box(.68,.14,.276,.01),at(0,-.379,.084));
  B.add(key,box(.22,.19,.82,.01),at(0,-.216,.20,0,1,-.16));
  B.add('gold',box(.23,.049,.77,.01),at(0,-.309,.21,0,1,-.16));
  for(const d of [1,-1]){
    B.add(key,box(.21,.285,.286,0),at(d*.27,-.296,.114,0,1,0,-d*.37));
    B.add('gold',box(.28,.042,.31,0),at(d*.32,-.166,.114));
  }
  if(!lamp) return;
  B.add('gold',prism(5,.019,.018,.62),at(0,-.34,.568));
  B.add('gold',prism(6,.162,.05,.12),at(0,-.641,.568));
  shade(B,glow,lathe([[.087,-1.04],[.14,-.99],[.158,-.8],[.12,-.7]],8),at(0,0,.568),8);
  B.add('gold',prism(6,.04,.14,.113),at(0,-1.066,.568));
  B.add(key,prism(5,.025,.061,.23),at(0,-1.201,.568));
}
// Fold the exposed edge back to the ceiling board. Looking up through an
// upturned roof should reveal a carved soffit instead of the sky.
function roofSoffit(B,key,rim,m) {
  const pos=[],idx=[];
  for(let i=0;i<rim.length;i++){
    const [x,y,z]=rim[i];
    const p=.90/(1+.12*y);
    pos.push(x,y,z,x*.992,y-.133,z*.992,x*p,-.077,z*p);
    if(i) for(let j=i*3;j<i*3+2;j++) idx.push(j-3,j,j+1,j-3,j+1,j-2);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setIndex(idx); g.computeVertexNormals();
  B.add(key,g,m,key==='wood'?0x9c705d:0xd7dcf1);
}
function octRoof(B, m, r, h, { key = 'roofB', n = 8, up = 0.4, top = 0.12, carved = false } = {}) {
  const prof = (v) => 1 - Math.pow(v, 0.6); for (let k = 0; k < n; k++) { const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2, nu = 10, nv = 6, pos = [], uv = [], idx = []; const A = [Math.cos(a0), Math.sin(a0)], C = [Math.cos(a1), Math.sin(a1)], side = r * 2 * Math.sin(Math.PI / n); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = j / nv, u = i / nu, R = top + (r - top) * v, e = Math.pow(Math.abs(u * 2 - 1), 4) * v * v * up, R2 = R * (1 + e * 0.12); pos.push((A[0] + (C[0] - A[0]) * u) * R2, h * prof(v) + e + Math.abs(Math.sin(u * Math.PI * 5)) * 0.04 * v, (A[1] + (C[1] - A[1]) * u) * R2); uv.push(128 + u * side * 0.6, v * r * 0.6); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); B.add(key, g, m, 0xffffff, true);
    if(carved){
      const rim=[];
      for(let i=0;i<=10;i++){
        const t=i/10, y=up*Math.pow(Math.abs(t*2-1),4);
        const R=r*(1+.12*y);
        rim.push([R*(A[0]+(C[0]-A[0])*t), y+.006, R*(A[1]+(C[1]-A[1])*t)]);
      }
      roofSoffit(B,key,rim,m);
      B.add('gold',tube(rim,.036,10,4),m);
      B.add(key,tube(rim.map(([x,y,z])=>[x*.98,y-.071,z*.98]),.082,10,5),m,0x89898e);
      const stem=mul(m,place(0,0,0,Math.PI/2-a0));
      B.add('gold',tube([[0,up*.26,r*.8],[0,up*.63,r*.99],[0,up+.08,r+.24],[0,up+.29,r+.23]],.067,7,5,t=>1.25-.9*t),stem);
      B.add('gold',prism(5,.049,.041,.34),mul(stem,place(0,up-.12,r+.16)));
      B.add('gold',prism(6,.141,.061,.18),mul(stem,place(0,up-.296,r+.16)));
      B.add('glowG',prism(5,.04,.054,.117),mul(stem,place(0,up-.411,r+.16)));
      bracket(B,mul(stem,place(0,0,r-.71,0,.89)),key,'glowG',k%2===0);
    }
    const P = []; for (let i = 0; i <= 5; i++) { const v = i / 5, R = top + (r - top) * v; P.push([A[0] * R * (1 + v * v * up * 0.12), h * prof(v) + v * v * up + 0.05, A[1] * R * (1 + v * v * up * 0.12)]); } P.push([A[0] * (r + 0.28), up + 0.34, A[1] * (r + 0.28)]); B.add('gold', tube(P, 0.06, 10, 5, (t) => 1.1 - t * 0.5), m); }
  B.add('wood', prism(n, r * 0.94, r * 0.94, 0.08, Math.PI / 2 + (n % 2 ? 0 : 0)), mul(m, place(0, -0.03, 0)), 0xa03828);
}
function column(B, m, h, r, { key = 'lacquer', bands = true, tint = 0xffffff } = {}) { B.add(key, cyl(r * 0.92, r, h, 14), mul(m, place(0, h / 2, 0)), tint); B.add('marble', lathe([[0, 0], [r * 1.7, 0], [r * 1.7, 0.1], [r * 1.35, 0.2], [r * 1.5, 0.28], [r * 1.05, 0.36], [0, 0.36]], 14), m); if (bands) { B.add('gold', cyl(r * 1.08, r * 1.08, 0.12, 14), mul(m, place(0, 0.5, 0))); B.add('gold', lathe([[r, 0], [r * 1.2, 0.08], [r * 1.05, 0.16], [r * 1.5, 0.34], [0, 0.34]], 14), mul(m, place(0, h - 0.34, 0))); } }
function dragonColumn(B, m, h, r, glow = 'glowB', tint = 0xffffff) {
  const key=glow==='glowR'?'redGlaze':'blueGlaze';
  const at=(...v)=>mul(m,place(...v));
  B.add('gold',prism(12,r*2.08,r*2.11,.085),at(0,.405,0));
  B.add(key,prism(12,r*1.88,r*1.52,.22),at(0,.63,0));
  B.add('gold',prism(12,r*1.62,r*1.64,.064),at(0,.72,0));
  B.add('gold',prism(12,r*1.27,r*1.56,.12),at(0,h-.343,0));
  B.add(key,prism(12,r*1.61,r*1.76,.24),at(0,h-.166,0));
  B.add('gold',prism(12,r*1.81,r*1.89,.074),at(0,h-.022,0));
  B.add('jade',lathe([[r*1.92,0],[r*1.95,.075],[r*1.45,.18],[r,.27],[0,.27]],12),at(0,h,0),tint);
  B.add('gold',prism(8,r*1.19,r*1.26,.075),at(0,h+.256,0));
  B.add(glow,lathe([[r*.8,0],[r*.89,.155],[r*.72,.31],[0,.345]],8),at(0,h+.29,0));
  B.add(key,lathe([[r*1.52,0],[r*1.48,.111],[r*.6,.224],[0,.478]],8),at(0,h+.584,0));
  B.add('gold',prism(8,r*1.58,r*1.56,.055),at(0,h+.615,0));
  B.add('gold',prism(6,r*.4,0,.4),at(0,h+.986,0));
  aureole(B,at(0,h+.46,.215),glow,3);
  for(let k=0;k<6;k++){
    const q=at(0,h,0,k*Math.PI/3);
    B.add('gold',prism(5,.038,.047,.42),mul(q,place(0,.416,r*.835)));
    B.add('gold',box(.15,.15,.04,.01),mul(q,place(0,-.165,r*1.69,0,1,0,.785)));
  }
  B.add('marble', lathe([[0, 0], [r * 2.3, 0], [r * 2.3, 0.18], [r * 1.9, 0.3], [r * 2, 0.5], [r * 1.35, 0.72], [r, 0.8], [r * 0.94, h - 0.5], [r * 1.5, h - 0.2], [r * 1.5, h], [0, h]], 18), m, tint); const P = [], N = 34; for (let i = 0; i <= N; i++) { const t = i / N, a = t * Math.PI * 5, R = r * 1.22 + Math.sin(t * Math.PI) * r * 0.12; P.push([Math.cos(a) * R, 0.9 + t * (h - 1.7), Math.sin(a) * R]); } const L = P[N]; P.push([L[0] * 1.5, L[1] + 0.18, L[2] * 1.5 + 0.1]); B.add('gold', tube(P, r * 0.3, 90, 7, (t) => 0.25 + Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62) * 0.95), m);
  const hd = mul(m, place(L[0] * 1.6, L[1] + 0.2, L[2] * 1.6, Math.atan2(L[0], L[2]), r * 1.5)); B.add('gold', box(0.5, 0.36, 0.8, 0.12), hd); B.add('gold', box(0.36, 0.16, 0.5, 0.06), mul(hd, place(0, -0.16, 0.36))); for (const s of [1, -1]) { B.add('gold', tube([[s * 0.16, 0.12, -0.2], [s * 0.32, 0.42, -0.45], [s * 0.3, 0.62, -0.8]], 0.06, 8, 5, (t) => 1.1 - t), hd); B.add(glow, new T.SphereGeometry(0.07, 8, 6), mul(hd, place(s * 0.2, 0.1, 0.22))); }
}
/** A small hexagonal shrine, repeated down the lane. Its lamp and radial
 * ornaments share the existing stone, brass and lit-material batches. */
function lantern(B, m, glow = 'glowG') {
  const at=(...p)=>mul(m,place(...p));
  B.add('stone',lathe([[0,-.27],[.46,-.27],[.46,.06],[.39,.17],[.26,.22],[.17,.4],[.14,.86],[.26,.98],[.36,1.05],[.33,1.18],[0,1.18]],8),m,0xb0bcc6);
  B.add('gold',prism(8,.41,.40,.049),at(0,.111,0));
  B.add('gold',prism(6,.36,.37,.061),at(0,1.16,0));
  shade(B,glow,lathe([[.20,-.235],[.248,-.184],[.249,.171],[.195,.235]],6),at(0,1.415,0));
  B.add('gold',prism(6,.33,.36,.055),at(0,1.643,0));
  B.add('gold',lathe([[.23,.32],[.184,.415],[.17,.462]],8),m);
  B.add('gold',prism(8,.22,.255,.041),at(0,.921,0));
  const strip = box(.04,.48,.04,.01);
  const ridge = prism(4,.037,.026,.48);
  for (let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    B.add('stone',strip,mul(at(0,0,0,a),place(0,1.414,.25)),0x474f57);
    B.add('gold',ridge,mul(at(0,0,0,a),place(0,1.824,.384,0,1,2.01)));
    B.add('gold',new T.OctahedronGeometry(.081),mul(at(0,0,0,a),place(0,.688,.158,0,[.52,2.55,.45])));
  }
  const cap=lathe([[0,1.61],[.57,1.68],[.58,1.736],[.34,1.774],[.12,1.94],[0,1.95]],6).toNonIndexed();
  cap.computeVertexNormals();
  B.add('stone',cap,m,0x4c6b75);
  B.add('gold',lathe([[.13,1.89],[.105,1.98],[.044,2.04],[0,2.07]],6),m);
  B.add(glow,crystalGeo(.062,.16,5),at(0,2.01,0));
  aureole(B,at(0,1.58,.17),glow,2.57);
}
function steps(B, m, w, n, rise, run, key = 'marble') { for (let i = 0; i < n; i++) B.add(key, box(w, rise, run * (n - i), 0.03), mul(m, place(0, rise * (i + 0.5), (run * (n - i)) / 2))); }
function railing(B,m,len,h=.8){
  const n=Math.max(1,Math.round(len/1.6)), step=len/n;
  const at=(...a)=>mul(m,place(...a));
  const post=prism(8,.133,.114,h+.1,Math.PI/8);
  const cap=lathe([[.129,0],[.156,.053],[.101,.11],[.127,.166],[.061,.25],[0,.277]],6);
  const band=box(.249,.056,.249,.016);
  const radius=Math.min(step*.23,.31*h);
  const strut=box(radius*Math.SQRT2+.015,.066,.077,0);
  for(let i=0;i<=n;i++){
    const x=i*step-len/2;
    B.add('marble',post,at(x,(h+.1)*.5,0));
    B.add('marble',cap,at(x,h+.115,0));
    B.add('gold',band,at(x,h+.101,0));
    B.add('marble',box(.284,.154,.284,.02),at(x,.069,0));
    if(i===n)break;
    const c=x+step*.5;
    for(const sign of [-1,1]){
      B.add('marble',box(step-.196,.115,.137,.02),at(c,.48*h+sign*radius,0));
      for(const d of [-1,1]){
        B.add('gold',strut,at(c+sign*radius*.5,.48*h+d*radius*.5,0,0,1,0,-sign*d*Math.PI/4));
      }
      B.add('marble',box(.088,radius*2,.081,.01),at(c+sign*.266*step,.48*h,0));
    }
    B.add('gold',box(.045,radius*2,.05,0),at(c,.48*h,0));
    B.add('gold',box(radius*.514,radius*.514,.104,0),at(c,.48*h,0,0,1,0,Math.PI/4));
  }
}

/** A palace hall with stone terrace, colonnade and double-eaved roof. */
function hall(B, m, w, d, key, glow, floors = 2) {
  B.add('marble', box(w + 4, 1, d + 4, 0.08), mul(m, place(0, 0.5, 0))); B.add('marble', box(w + 2.4, 0.8, d + 2.4, 0.08), mul(m, place(0, 1.4, 0))); railing(B, mul(m, place(0, 1, d / 2 + 1.8)), w + 3.4); steps(B, mul(m, place(0, 0, d / 2 + 1.6)), 3.4, 6, 0.3, 0.32); let y = 1.8, W = w, D = d;
  for (let f = 0; f < floors; f++) { const H = f ? 1.7 : 3.6; B.add('lacquer', box(W * 0.8, H, D * 0.72, 0.03), mul(m, place(0, y + H / 2, 0)), 0xf0d8c8); const n = Math.round(W / 2.1); for (let i = 0; i <= n; i++) for (const s of [1, -1]) column(B, mul(m, place(-W / 2 + 0.3 + ((W - 0.6) * i) / n, y, s * (D / 2 - 0.3))), H, 0.2); for (let i = 0; i < n; i++) { const x = -W / 2 + 0.3 + ((W - 0.6) * (i + 0.5)) / n; if (Math.abs(x) < W * 0.4) { shade(B,'glowG',new T.PlaneGeometry(.85,H*.55),mul(m,place(x,y+H*.45,D*.36+.04)),4,true); for (const q of [-0.22, 0, 0.22]) B.add('wood', box(0.05, H * 0.56, 0.08, 0.01), mul(m, place(x + q, y + H * 0.45, D * 0.36 + 0.04))); B.add('gold', box(0.95, 0.07, 0.1, 0.02), mul(m, place(x, y + H * 0.74, D * 0.36 + 0.04))); } } B.add('gold', box(W, 0.16, D, 0.03), mul(m, place(0, y + H - 0.05, 0))); for (let i = 0; i < n * 2; i++) for (const s of [1, -1]) B.add('roofG', box(0.3, 0.24, 0.5, 0.02), mul(m, place(-W / 2 + (W * (i + 0.5)) / (n * 2), y + H + 0.14, s * (D / 2 + 0.06))), 0x77c6a8); y += H + 0.3; roof(B, mul(m, place(0, y, 0)), W, D, f === floors - 1 ? 2.3 : 1.15, { key, over: 2, ridge: f === floors - 1 ? 0.5 : 0.62, up: 0.7 }); y += f === floors - 1 ? 0 : 0.95; W *= 0.74; D *= 0.7; }
  B.add(glow, crystalGeo(0.3, 1, 6), mul(m, place(0, y + 2.4, 0)));
}
function pagoda(B,m,r,floors,key) {
  const at=(...a)=>mul(m,place(...a));
  B.add('marble',prism(8,r*1.5,r*1.4,.8),at(0,.4,0));
  B.add('gold',prism(8,r*1.43,r*1.39,.085),at(0,.78,0));
  let y=.8;
  const windowFrame=box(.056,.68,.054,0);
  const lattice=box(.025,.56,.037,0);
  for(let f=0;f<floors;f++){
    const R=r*(1-f*.11),H=1.5-f*.08;
    B.add('lacquer',prism(8,R*.78,R*.76,H),at(0,y+H/2,0),0xa89488);
    B.add(key,prism(8,R*.89,R*.86,.21),at(0,y+.108,0));
    for(let i=0;i<8;i++){
      const a=((i+.5)/8)*Math.PI*2;
      const frame=mul(at(0,y+H*.53,0,a),place(0,0,R*.728,0,[Math.min(1,R*1.12),1,1]));
      const face=(x,h,z)=>mul(frame,place(x,h,z));
      B.add('glowG',box(.407,.56,.035,0),face(0,0,0));
      for(const s of [-1,1]){
        B.add('gold',windowFrame,face(s*.235,0,.014));
        B.add('wood',lattice,face(s*.07,0,.026));
        B.add('gold',box(.55,.055,.096,0),face(0,s*.305,0));
      }
      B.add('wood',box(.44,.036,.066,0),face(0,.119,.023));
    }
    y+=H;
    octRoof(B,at(0,y,0),R*1.3,.75,{key,up:.32,top:R*.5,carved:f<2});
    y+=.62;
  }
  B.add('gold',lathe([[0,0],[.28,.1],[.12,.4],[.24,.7],[.07,1],[.03,1.9],[0,2]],10),at(0,y,0));
  for(const h of [.44,.77,1.1,1.37])B.add('gold',prism(8,.48-h*.19,.37-h*.19,.063),at(0,y+h,0));
  B.add('glowG',new T.SphereGeometry(.136,10,6),at(0,y+1.79,0));
}
function arch(B, m, w, h, key) { for (const s of [1, -1]) { column(B, mul(m, place(s * w * 0.5, 0, 0)), h, 0.28); column(B, mul(m, place(s * w * 0.82, 0, 0)), h * 0.72, 0.22); roof(B, mul(m, place(s * w * 0.68, h * 0.78, 0)), w * 0.36, 1, 0.6, { key, over: 0.5, up: 0.35 }); B.add('lacquer', box(w * 0.36, 0.3, 0.26), mul(m, place(s * w * 0.66, h * 0.66, 0))); } B.add('lacquer', box(w * 1.06, 0.4, 0.32), mul(m, place(0, h * 0.8, 0))); B.add('lacquer', box(w * 1.06, 0.3, 0.28), mul(m, place(0, h, 0))); B.add('roofG', box(w * 0.4, h * 0.14, 0.16), mul(m, place(0, h * 0.9, 0)), 0x4d8fae); B.add('gold', box(w * 0.43, h * 0.17, 0.1), mul(m, place(0, h * 0.9, 0))); roof(B, mul(m, place(0, h + 0.2, 0)), w * 0.9, 1.3, 1, { key, over: 0.7, up: 0.5 }); }
function bridge(B, m, len, w, rise) { const n = 14; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = (t - 0.5) * len, y = Math.sin(t * Math.PI) * rise, sl = Math.cos(t * Math.PI) * rise * Math.PI / len; B.add('sand', box(len / n * 1.08, 0.34, w, 0.04), mul(m, place(x, y, 0, 0, 1, 0, Math.atan(sl)))); for (const s of [1, -1]) { B.add('marble', box(len / n * 1.04, 0.1, 0.14, 0.02), mul(m, place(x, y + 0.95, s * w * 0.48, 0, 1, 0, Math.atan(sl)))); B.add('marble', box(0.16, 0.95, 0.16, 0.02), mul(m, place(x, y + 0.6, s * w * 0.48))); B.add('marble', new T.SphereGeometry(0.11, 8, 6), mul(m, place(x, y + 1.14, s * w * 0.48))); } } for (const s of [1, -1]) B.add('block', box(1.2, rise + 1.6, w * 1.05, 0.08), mul(m, place(s * len * 0.5, -0.4, 0))); }

/* ---------------- gameplay structures ---------------- */
function petalG(len, w, curl, up) { const nu = 4, nv = len<.8?4:6, pos = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = j / nv, u = (i / nu) * 2 - 1, W = w * Math.sin(Math.pow(v, 0.7) * Math.PI * 0.86 + 0.28), a = v * curl * 1.6; pos.push(u * W, Math.sin(a + up) * len * v, Math.cos(a + up) * len * v - u * u * W * 0.35); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b, a, b, a + 1, a + 1, b, b + 1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return f; }
const lotus = (B, key, m, n, r, len, w, curl, up, off = 0, tint = 0xffffff) => { const g = petalG(len, w, curl, up); for (let i = 0; i < n; i++) B.add(key, g, mul(m, place(0, 0, 0, ((i + off) / n) * Math.PI * 2), place(0, 0, r)), tint); };
/** Lane tower. Three readable masses: a broad stepped foundation, a tapered stone body framed by four buttresses,
    and an open brass claw that cradles the crystal above a single modest eave. */
function towerGeometry(team, tier) {
  const B = new Batch(), k = team ? 'roofR' : 'roofB', g = team ? 'glowR' : 'glowB', s = 1 + (tier - 1) * 0.08, st = team ? 0xe6dcd4 : 0xeef4fa, dk = team ? 0x9a8f88 : 0x8d99a4, M0 = place(0, 0, 0, Math.PI / 8, s), at = (...a) => mul(M0, place(...a)), side = (i, n, o = 0) => { const a = ((i + o) / n) * Math.PI * 2; return mul(place(0, 0, 0, 0, s), place(0, 0, 0, a)); };
  B.add('stone', prism(8, 2.55, 2.42, 0.5), at(0, 0.12, 0), dk); B.add('stone', prism(8, 2.16, 2.06, 0.34), at(0, 0.53, 0), st); B.add('stone', prism(8, 1.74, 1.62, 0.36), at(0, 0.87, 0), dk);
  for (let i = 0; i < 8; i++) B.add(g, box(0.62, 0.035, 0.07, 0.01), mul(side(i, 8), place(0, 0.705, 1.84)));
  B.add('stone', prism(8, 1.24, 0.84, 3), at(0, 2.5, 0), st); B.add('stone', prism(8, 1.4, 1.26, 0.26), at(0, 1.16, 0), st);
  for (let i = 0; i < 4; i++) { const q = side(i, 4, 0.5); B.add('stone', box(0.46, 2.5, 0.62, 0.06), mul(q, place(0, 2.2, 1.14, 0, 1, -0.16)), dk); B.add('stone', box(0.6, 0.5, 0.8, 0.07), mul(q, place(0, 1.2, 1.34)), st); B.add('gold', box(0.54, 0.14, 0.7, 0.04), mul(q, place(0, 3.42, 0.96, 0, 1, -0.16))); B.add('stone', prism(4, 0.3, 0.06, 0.34, Math.PI / 4), mul(q, place(0, 3.64, 0.92)), st);
    const f = side(i, 4); B.add(k, box(0.56, 1.9, 0.08, 0.03), mul(f, place(0, 2.42, 1.0, 0, 1, -0.135))); for (const e of [-1, 1]) B.add('gold', box(0.05, 2, 0.1, 0.02), mul(f, place(e * 0.31, 2.42, 1.01, 0, 1, -0.135))); for (const e of [-1, 1]) B.add('gold', box(0.67, 0.05, 0.1, 0.02), mul(f, place(0, 2.42 + e, 1.01 - e * 0.135, 0, 1, -0.135))); B.add(g, box(0.09, 1.15, 0.05, 0.01), mul(f, place(0, 2.46, 1.045, 0, 1, -0.135))); B.add(g, prism(4, 0.13, 0.13, 0.05, 0).rotateX(Math.PI / 2), mul(f, place(0, 3.16, 0.95, 0, 1, -0.135))); }
  B.add('gold', prism(8, 0.94, 0.94, 0.1), at(0, 4.04, 0)); B.add('stone', prism(8, 0.88, 1.34, 0.42), at(0, 4.28, 0), st); octRoof(B, at(0, 4.52, 0), 2.05, 0.69, { key: k, up: 0.49, top: 0.78, carved:true }); B.add('stone', prism(8, 0.86, 0.74, 0.5), at(0, 5.2, 0), st); B.add('gold', prism(8, 0.84, 0.84, 0.09), at(0, 5.4, 0)); B.add('stone', lathe([[0.74, 0], [0.5, 0.16], [0.2, 0.2], [0, 0.2]], 8), at(0, 5.44, 0, Math.PI / 8), dk);
  const enamel=team?'redGlaze':'blueGlaze';
  const cream=team?new T.Color(1.76,1.15,.84):new T.Color(1.44,1.47,1.40);
  for(let i=0;i<4;i++){
    const q=side(i,4,.5);
    carvedLeaf(B,q,[
      [5.15,.51,.11,.08],[5.52,.99,.39,.19],[6.01,1.28,.32,.15],
      [6.71,1.34,.19,.104],[7.48,1.05,.016,.018]
    ],enamel,0xf4f5fa,g);
    carvedLeaf(B,side(i,4),[
      [1.02,1.19,.16,.08],[1.51,1.43,.38,.17],[2.21,1.37,.29,.16],[2.78,1.19,.023,.022]
    ],'stone',cream);
    const at=(...a)=>mul(q,place(...a));
    B.add('gold',prism(8,.34,.31,.11),at(0,1.53,1.27));
    B.add(enamel,prism(8,.26,.209,1.69),at(0,2.398,1.159,0,1,-.16));
    B.add('gold',prism(8,.235,.248,.13),at(0,3.25,1.036));
    B.add('stone',lathe([[0,-.12],[.53,-.12],[.55,.18],[.47,.29],[.48,.34],[.48,.42],[.38,.63],[.29,.67],[.29,.87],[0,.96]],8),at(0,0,2.11),cream);
    B.add('gold',prism(8,.53,.48,.074),at(0,.215,2.11));
    B.add(enamel,prism(8,.49,.48,.152),at(0,.333,2.11));
    B.add('gold',prism(8,.36,.34,.06),at(0,.76,2.11));
    shade(B,g,lathe([[.247,-.095],[.272,.001],[.217,.095]],8),at(0,.93,2.11),8);
    B.add('gold',prism(8,.25,.14,.138),at(0,1.069,2.11));
    B.add(enamel,prism(8,.166,.01,.26),at(0,1.23,2.11));
    const a=(i+.5)*Math.PI/2;
    aureole(B,at(0,.99,2.14,-a),g,1.59);
  }
  // Silhouettes distinguish the inner towers and the high ground.
  // Each crest has a solid enamel core, gold edge and an inset vein.
  if(tier>=2){
    for(let i=0;i<4;i++){
      const q=side(i,4);
      for(const sign of [-1,1]){
        const a=mul(q,place(sign*.28,0,0,sign*.45));
        carvedLeaf(B,a,[
          [4.88,.98,.11,.08],[5.23,1.26,.22,.16],[5.71,1.66,.19,.16],
          [6.18,1.79,.1,.071],[6.45,1.81,.005,.011]
        ],enamel,cream,'gold');
        B.add('gold',tube([[0,4.91,1.13],[0,5.08,1.48],[0,5.36,1.82],[0,5.86,2.04]],
          .057,12,6,t=>1.32-1.27*t),a);
      }
    }
  }
  if(tier===3){
    for(const [y,r] of [[3.34,1.51],[3.46,1.8],[3.56,1.746]]){
      B.add('gold',prism(8,r,r-.08,.062),at(0,y,0));
    }
    octRoof(B,at(0,3.48,0),1.84,.48,{key:k,up:.34,top:.96,carved:true});
    for(let i=0;i<8;i++){
      const q=side(i,8,.5);
      B.add(g,prism(8,.106,.101,.286),mul(q,place(0,3.22,1.534)));
      B.add('gold',lathe([[0,-.19],[.12,-.02],[.137,.02],[.084,.106],[0,.12]],8),mul(q,place(0,3.024,1.534)));
    }
  }
  aureole(B,at(0,6.39,.24,-Math.PI/8),g,4.68);
  B.add(enamel,lathe([[1.91,.431],[2.05,.496],[1.93,.625],[1.82,.666]],8),M0);
  B.add('gold',lathe([[2.16,.46],[2.165,.505],[2.13,.58]],8),M0);
  B.add('gold',prism(8,1.04,1.19,.12),at(0,4.17,0));
  B.add(enamel,prism(8,1.0,1.2,.255),at(0,4.34,0));
  lotus(B,enamel,at(0,5.2,0),12,.62,.59,.22,.58,.28);
  lotus(B,'gold',at(0,5.18,0),12,.62,.64,.178,.58,.31,.5);
  // Gilt lips, lacquered tile brackets and chimes stay in the same fading
  // batches and collapse with the tower, without adding a single draw.
  B.add('gold', prism(8,2.45,2.43,.057), at(0,.353,0));
  B.add('gold', prism(8,1.82,1.74,.09), at(0,.742,0));
  B.add(k, prism(8,1.73,1.68,.20), at(0,.88,0));
  B.add('gold', prism(8,1.67,1.61,.068), at(0,1.029,0));
  B.add(k, prism(8,1.43,1.37,.18), at(0,4.40,0));
  // A sunken, luminous oculus, surrounded by an engraved lip.
  B.add(enamel,prism(12,.79,.71,.19),at(0,5.55,0));
  B.add('gold',prism(12,.73,.714,.052),at(0,5.658,0));
  B.add(enamel,prism(12,.627,.598,.063),at(0,5.69,0));
  B.add(g,new T.TorusGeometry(.469,.038,5,24).rotateX(Math.PI/2),at(0,5.723,0));
  B.add('gold',prism(8,.33,.20,.099),at(0,5.751,0));
  B.add(g,prism(8,.179,.19,.056),at(0,5.816,0));
  for (let i=0;i<8;i++) {
    const lamp = mul(side(i,8,.5),place(0,4.31,1.61));
    B.add(g,new T.OctahedronGeometry(.109),mul(lamp,place(0,-.483,0,0,[.66,1.57,.66])));
    B.add('gold', prism(4,.12,.072,.27),lamp);
    B.add(g, prism(6,.065,.085,.15),mul(lamp,place(0,-.18,0)));
    B.add('gold', prism(6,.026,.089,.15),mul(lamp,place(0,-.32,0)));
    const inset = side(i,8);
    B.add('gold', box(.2,.05,.20,.01),mul(inset,place(0,.725,1.84,.785)));
    B.add('gold', box(.56,.04,.042,.01),mul(inset,place(0,.402,2.115)));
    for(const v of [-1,1]) B.add('gold', box(.045,.032,.318,.01),mul(inset,place(v*.42,.394,2.05,v*.34)));
    if(i%2) {
      // Swept enamel vanes tie the core into its four diagonal columns.
      const wing=inset;
      for(const sign of [-1,1]){
        const hook=[[0,3.03,1.2],[sign*.32,3.53,1.36],[sign*.45,3.76,1.56],[sign*.36,4.17,1.7]];
        B.add(enamel,tube(hook,.134,6,5,t=>1.05-.89*t),wing);
        B.add('gold',tube(hook.map(([x,y,z])=>[x,y,z+.061]),.041,6,4,t=>1.24-t),wing);
      }
      B.add('gold', prism(4,.19,.19,.048).rotateX(1.57),mul(inset,place(0,2.77,1.394,0,[1,1.42,1],-.16)));
      B.add(g, prism(4,.115,.115,.056).rotateX(1.57),mul(inset,place(0,2.77,1.41,0,[1,1.42,1],-.16)));
    }
  }
  if (tier>1) for(let i=0;i<4;i++) {
    const q=side(i,4);
    const mount=(y)=>mul(q,place(0,y,1.86));
    B.add(enamel,prism(8,.37,.27,.36),mount(.802));
    B.add('gold',prism(8,.29,.3,.077),mount(.987));
    B.add('stone',prism(8,.27,.23,.13),mount(1.061),cream);
    B.add('gold',prism(8,.245,.24,.036),mount(1.129));
    B.add(team ? 'crysR' : 'crysB',crystalGeo(.17,.83,6),mount(1.15));
  }
  if(tier>2) for(let i=0;i<4;i++) {
    const q=side(i,4,.5);
    B.add('gold',prism(8,.17,.10,.34),mul(q,place(0,1.296,2.11)));
    B.add(enamel,prism(8,.12,.09,.49),mul(q,place(0,1.67,2.11)));
    B.add('gold',prism(8,.19,.05,.36),mul(q,place(0,2.03,2.11)));
  }
  return B.build({ fade: true });
}
function rubbleGeometry(team) { const B = new Batch(), st = team ? 'block' : 'marble'; B.add('block', prism(8, 2.55, 2.42, 0.5), place(0, 0.12, 0, 0.39), 0x8d8c8a); B.add(st, prism(8, 1.8, 1.3, 0.9), place(0, 0.8, 0, 0.39, 1, 0.06, 0.05), 0x8d8880); let s = 5; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 22; i++) { const a = r() * 6.28, d = 1 + r() * 2.1; B.add(i % 5 ? st : 'gold', box(0.3 + r() * 0.5, 0.25 + r() * 0.4, 0.3 + r() * 0.5), place(Math.cos(a) * d, 0.25 + (d < 1.6 ? 0.9 : 0), Math.sin(a) * d, r() * 6, 1, r(), r()), 0x9a9288); } return B.build(); }
/** Sectioned spearleaf. A ridged face, its contrasting spine, and thin
 * raised edge binding all follow the same profile. Rows are height,
 * distance from the axis, half-width and half-thickness. */
function carvedLeaf(B, frame, rows, body, tint, vein='gold') {
  const pts=[], uv=[], indices=[], edgeL=[], edgeR=[], rib=[];
  rows.forEach(([y,z,w,d],i)=>{
    const j=i*4;
    pts.push(-w,y,z, 0,y,z+d, w,y,z, 0,y,z-d);
    // Lay the inlay relative to the centre vein. World projections switch
    // axes on the curved tip and would split the gold design at each facet.
    const middle=.5/6.1, v=(y-rows[0][0])*.37;
    uv.push(middle-.34*w,v,middle,v,middle+.34*w,v,middle,v);
    edgeL.push([-w,y,z]); edgeR.push([w,y,z]); rib.push([0,y,z+d]);
    if(i) for(let v=0; v<4; v++) {
      const a=j+v, b=j+(v+1)%4;
      indices.push(a-4,b-4,a,b-4,b,a);
    }
  });
  const raw=new T.BufferGeometry();
  raw.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  raw.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  raw.setIndex(indices);
  const g=raw.toNonIndexed();
  g.computeVertexNormals();
  B.add(body,g,frame,tint,true);
  const width=rows[1][2]*.082;
  for(const e of [edgeL,edgeR]) B.add('gold',tube(e,width,10,4,t=>1.27-.66*t),frame);
  B.add(vein,tube(rib,width*.82,10,4,t=>.4+Math.sin(t*3.1)),frame);
}

/** The core is suspended in a lotus basin, encircled by six reliquaries
 * and two alternating tiers of carved petals. The dynamic gem, beam and
 * orbital jewellery are attached by World and remain independent. */
function crystalBase(team) {
  const B = new Batch(), g=team?'glowR':'glowB', gem=team?'crysR':'crysB';
  const glaze=team?'redGlaze':'blueGlaze', rock=team?'stone':'jade';
  const teal=team?0xa25742:0x3c7882, dark=team?0x62393c:0x315569;
  const ivory=team?new T.Color(1.65,1.10,.83):new T.Color(1.7,1.25,1.15);
  const gold=team?0xffdb98:0xffefd3;
  const radial=(k,n=6)=>place(0,0,0,Math.PI*2*k/n);
  const mould=(mat,profile,tint,n=48) => B.add(mat,lathe(profile,n),null,tint);
  const orbit=(mat,r,y,thick,tint)=>B.add(mat,
    new T.TorusGeometry(r,thick,6,72).rotateX(Math.PI/2),place(0,y,0),tint);

  // The alternating chamfers catch directional light without an expensive
  // bevel modifier. Dark recesses between them give the terrace weight.
  mould('stone',[[0,-.16],[5.48,-.16],[5.49,.06],[5.37,.14],[5.29,.16],[5.25,.27],[0,.27]],dark,24);
  mould('gold',[[5.45,.08],[5.44,.13],[5.32,.18],[5.23,.19]],gold,24);
  mould(rock,[[5.29,.18],[5.34,.24],[5.28,.35],[4.5,.35],[4.34,.44],[4.32,.57],[3.2,.57]],ivory,24);
  mould(glaze,[[5.15,.353],[4.68,.358],[4.55,.402]],0xeee6d6,24);
  mould('stone',[[4.32,.58],[3.5,.58],[3.4,.74],[0,.74]],teal);
  for(const [r,y,w] of [[5.16,.36,.036],[4.59,.396,.032],[4.29,.58,.043],[3.51,.59,.029]]) {
    orbit('gold',r,y,w,gold);
  }
  orbit(g,4.11,.587,.046);
  mould(rock,[[3.49,.61],[3.5,.82],[3.32,.96],[2.73,1.06],[2.46,1.26],[2.45,1.38],[2.78,1.76],[2.67,1.85],[1.32,1.99],[0,1.99]],0x94a797);
  mould('gold',[[3.51,.73],[3.55,.81],[3.49,.87],[3.31,.94]],gold);
  mould(glaze,[[3.38,.931],[2.64,1.14],[2.53,1.35],[2.6,1.55]],0xffffff);
  orbit('gold',2.51,1.34,.074);
  orbit('gold',2.714,1.844,.067);
  orbit(g,1.82,1.974,.102);
  mould('gold',[[1.55,1.89],[1.44,2.07],[.88,2.21],[.68,2.44],[0,2.48]],0xb4805c,18);
  orbit(g,.91,2.225,.077);

  // Engraved stars and the amber and
  // jade ribs of the submerged lotus are all in the original material batches.
  for(let i=0;i<24;i++){
    const q=radial(i+.5,24);
    const at=(...a)=>mul(q,place(...a));
    B.add('gold',box(.378,.035,.378,0),at(0,.372,4.88,.785),gold);
    B.add(glaze,box(.265,.037,.265,0),at(0,.387,4.88,.785));
    B.add(i%2?g:'gold',box(.14,.047,.14,0),at(0,.4,4.88,.785));
    for(const sign of [-1,1]){
      B.add('gold',box(.39,.033,.037,0),at(sign*.388,.366,4.886,sign*.25),gold);
    }
    // Petal-shaped chasing across the ring of blue enamel.
    const line=[[0,.61,4.03],[.29,.615,3.88],[.35,.62,3.72],[.14,.619,3.56],[0,.613,3.81]];
    for(const sign of [1,-1]) B.add('gold',tube(line.map(([x,y,z])=>[x*sign,y,z]),.027,7,4),q);
    B.add(g,box(.1,.045,.1,0),at(0,.613,3.89,.785));
    if(i%2===1) continue;
    B.add('gold',box(.13,.051,.79,0),at(0,.606,3.90));
    B.add(rock,box(.25,.062,.61,.017),at(0,.63,3.81),ivory);
  }
  lotus(B,'gold',place(0,1.52,0),18,1.44,1.60,.407,.4,.24);
  lotus(B,glaze,place(0,1.47,0),18,1.5,1.54,.403,.37,.22,.5);
  lotus(B,rock,place(0,.91,0),18,2.72,1.12,.48,.44,.17,.5,ivory);
  for(let i=0;i<6;i++){
    const q=radial(i+.5), z=4.41, main=i%2;
    const at=(...a)=>mul(q,place(...a));
    const cradle=mul(q,place(0,0,0,0,[1,main?.88:1,1]));
    carvedLeaf(B,cradle,[
      [.84,2.64,.26,.17],[1.46,3.35,.79,.35],[2.54,3.66,.62,.3],
      [3.71,3.66,.44,.22],[4.82,3.25,.32,.18],[5.99,2.48,.025,.02]
    ],glaze,0xf1f3fa,g);
    for(const d of [-1,1]){
      const curling=[[0,2.03,3.81],[.26*d,2.52,3.87],[.48*d,2.87,3.76],
        [.27*d,3.17,3.86],[.20*d,3.06,3.90],[.28*d,3.02,3.86]];
      B.add('gold',tube(curling,.046,11,5,t=>1.1-.42*t),cradle);
    }
    const ring=mul(cradle,place(0,2.77,3.96,0,[1,1.4,1]));
    B.add('gold',prism(4,.46,.46,.094).rotateX(Math.PI/2),ring,gold);
    B.add(rock,prism(4,.35,.35,.105).rotateX(Math.PI/2),mul(ring,place(0,0,.02)),teal);
    B.add(g,prism(4,.18,.18,.145).rotateX(Math.PI/2),mul(ring,place(0,0,.031)));
    B.add('gold',tube([[0,4.6,3.32],[0,5.91,2.54],[0,6.45,2.42]],.087,8,6,t=>1.3-t),cradle);
    const cheek=radial(i);
    carvedLeaf(B,cheek,[
      [.87,2.62,.21,.18],[1.39,3.16,.58,.22],[1.94,3.38,.67,.25],
      [2.34,3.61,.38,.14],[2.77,3.87,.015,.008]
    ],rock,ivory);
    // Inner ring of translucent rising buds.
    B.add(gem,crystalGeo(.46,main?2.78:2.48,6),mul(cheek,place(0,1.56,1.23,0,1,.31)));
    // Small ceremonial altars, gold-tipped brackets at their shoulders.
    B.add('stone',lathe([[0,.23],[.78,.23],[.81,.5],[.68,.63],[.6,.68],[.58,.81],[.65,.87],[.62,.96],[0,.96]],8),at(0,0,z),dark);
    B.add('gold',prism(8,.73,.72,.083),at(0,.633,z),gold);
    B.add('gold',prism(8,.64,.66,.057),at(0,.939,z));
    B.add(g,prism(8,.51,.53,.07),at(0,.982,z));
    B.add(gem,crystalGeo(.297,1.39,6),at(0,.87,z));
    for(const d of [-1,1]){
      B.add('gold',tube([[d*.28,.97,z],[d*.46,1.25,z],[d*.34,1.72,z],[d*.25,1.91,z]],.052,7,5,t=>1.44-1.3*t),q);
    }
    const p = new T.Vector3(0,1.12,z).applyMatrix4(q);
    aureole(B,place(p.x,p.y,p.z),g,2.25);
  }
  aureole(B,place(0,3.56,.45),g,9.4);
  aureole(B,place(0,6.4,.39),g,6.8);
  return B.build({fade:true});
}

return {crystalMat,aureole,mats,fadeMats,Batch,place,mul,box,lathe,cyl,prism,tube,crystalGeo,roof,bracket,octRoof,column,dragonColumn,lantern,steps,railing,hall,pagoda,arch,bridge,towerGeometry,rubbleGeometry,crystalBase};
})();
const {occUniforms,occlude,OCC_HEAD} = (() => {
/** Clean see-through treatment: scenery standing between the camera and a visible hero thins out smoothly.
    With MSAA the fade is resolved through sample coverage, so there is no screen-door pattern. */

const OCC_HEAD = /* glsl */`uniform vec4 uOcc[4]; uniform float uMsaa; float occIgn(){ return fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); }
 float occFade(vec3 p, float lo){
   vec3 delta=p-cameraPosition;
   float f=1.;
   // A third-person tower cutaway can pass through the lens. Fade the
   // near shell too, where the projected hero mask starts too far away.
   // Other views never raise the weight above one.
   if(uOcc[0].w>1.){
     float nearLens=1.-smoothstep(.52,2.4,dot(delta,delta));
     f-=nearLens*smoothstep(1.,1.10,uOcc[0].w);
   }
   for(int i=0;i<4;i++){
     if(uOcc[i].w<=0.||p.y<uOcc[i].y+1.25) continue;
     vec3 a=uOcc[i].xyz+vec3(0.,1.1,0.)-cameraPosition;
     float t=dot(delta,a)/max(dot(a,a),.0001);
     if(t>.08&&t<.965) f=min(f,mix(1.,mix(lo,1.,smoothstep(1.5,3.3,length(delta-a*t))),uOcc[i].w));
   }
   return max(0.,f);
 }
 void occApply(inout vec4 c, float f){ if(f>.995) return; float n=occIgn(); if(uMsaa<.5){ if(f<n) discard; return; } float a=floor(f*4.+n)*.25; if(a<.2) discard; c.a*=a; }`;
const occUniforms = (u) => { u.uOcc = shared.occ; u.uMsaa = shared.msaa; };
function occlude(mat, key, lo = 0.16) {
  const prev = mat.onBeforeCompile; mat.alphaToCoverage = true;
  mat.onBeforeCompile = (s, r) => { prev?.call(mat, s, r); occUniforms(s.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvWP=(modelMatrix*wq).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; ${OCC_HEAD}`).replace('#include <dithering_fragment>', `#include <dithering_fragment>\ngl_FragColor.a=1.; occApply(gl_FragColor, occFade(vWP, ${lo.toFixed(2)}));`); };
  mat.customProgramCacheKey = () => 'occ-' + key; return mat;
}

return {occUniforms,occlude,OCC_HEAD};
})();
__cglOcclude = occlude;
const {meadow,crocus} = (() => {
/** Close photography layer. A small moving window over the same planting
 * coordinates used by the landscape prevents grass growing on the lane.
 * One GPU instance buffer, reused on cell changes, no extra shadow pass. */



function geometry(instanced=false) {
  const p=[],col=[],n=[],idx=[];
  const vertex=(x,y,z,c,a,tilt=.6)=>{
    const i=p.length/3;
    p.push(x,y,z);col.push(c.r,c.g,c.b);
    n.push(Math.cos(a)*tilt,Math.sqrt(1-tilt*tilt),Math.sin(a)*tilt);
    return i;
  };
  const finish=()=>{
    const g=instanced?new T.InstancedBufferGeometry():new T.BufferGeometry();
    for(const [name,array] of Object.entries({position:p,normal:n,color:col}))
      g.setAttribute(name,new T.Float32BufferAttribute(array,3));
    g.setIndex(idx);
    return g;
  };
  return {vertex,idx,finish};
}

function blades(){
  const {vertex,idx,finish}=geometry(true);
  const R=new Rand(490);
  for(let i=0;i<13;i++){
    const a=i*2.4, angle=a+R.r(-.94,.94), cx=Math.cos(angle),cz=Math.sin(angle);
    const d=R.r(.13,.59), x=d*Math.cos(a), z=d*Math.sin(a);
    const broad=i%4===0, h=broad?R.r(.16,.25):R.r(.19,.54);
    const w=broad?.044:R.r(.009,.024), length=R.r(.17,.41);
    const tip=new T.Color(R.pick([0x7fc279,0x5da874,0xb8d764,0x8aba52,0xa7ca63]));
    const curl=R.r(.23,.48), root=new T.Color(0x16382e);
    let prev;
    // Lean progressively along the stem instead of meeting at a hinge.
    // A four-row ribbon costs seven triangles including the tapered point.
    for(const t of [0,.31,.60,.82,1]){
      const u=t*t*length, y=h*(t+(broad?1.83:.83)*t*(1-t)-(broad?curl:.08)*t*t)-.05*(1-t);
      const half=w*(.31+.73*Math.sin(t*3.14))*(1-t*.38);
      if(t===1){
        const k=vertex(x+cx*u,y,z+cz*u,tip,angle,.27);
        idx.push(prev,prev+1,k);
        continue;
      }
      let k;
      for(const v of [-1,1]){
        const tone=root.clone().lerp(tip,t*(v>0?.89:.51));
        k=vertex(x+u*cx-v*half*cz,y,z+u*cz+v*half*cx,tone,angle+v*.78,.79-.38*t);
      }
      if(t>0)idx.push(prev,prev+1,k-1,prev+1,k,k-1);
      prev=k-1;
    }
  }
  return finish();
}

function meadow(group,sites){
  const capacity=1280, radius=16;
  const g=blades(),packed=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4);
  packed.setUsage(T.DynamicDrawUsage);
  g.setAttribute('bladePatch',packed);
  g.instanceCount=0;
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.64,side:T.DoubleSide});
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{t:shared.time,wind:shared.wind});
    s.vertexShader=s.vertexShader
      .replace('#include <common>',`#include <common>
        attribute vec4 bladePatch;
        uniform float t,wind;`)
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        float a=bladePatch.w*33.;
        mat2 rotateBlade=mat2(cos(a),sin(a),-sin(a),cos(a));
        objectNormal.xz=rotateBlade*objectNormal.xz;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vec3 dp=bladePatch.xyz-cameraPosition;
        float density=1.-smoothstep(64.,196.,dot(dp,dp));
        transformed.xz=rotateBlade*transformed.xz;
        float gust=sin(1.7*t+dot(bladePatch.xz,vec2(.43,.55))+.85*position.y);
        float wave=gust*.75+.35*sin(3.5*t+a+position.x*4.);
        transformed.xz+=vec2(.61,.37)*wave*wind*position.y*position.y;
        transformed*=density;
        transformed=bladePatch.xyz+transformed*bladePatch.w;
        transformed.y-=.08*(1.-density);`);
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',
      T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*vec3(.13,.21,.24);`);
  };
  m.customProgramCacheKey=()=>'nearGrass';
  const mesh=new T.Mesh(g,m);
  mesh.name='garden-closeup';
  mesh.visible=false;mesh.frustumCulled=false;mesh.receiveShadow=true;
  group.add(mesh);

  const bins=new Map();
  for(const p of sites){
    const key=Math.floor(p.x/8)*256+Math.floor(p.z/8);
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(p);
  }
  const last=new T.Vector3(Infinity,Infinity,Infinity);
  return camera=>{
    if(last.distanceToSquared(camera)<1)return;
    last.copy(camera);
    let n=0;
    const u=Math.floor(camera.x/8),v=Math.floor(camera.z/8);
    // Consume central regions first so the rare density cap only drops
    // the outermost blades, which are already under the fade threshold.
    outer:for(let r=0;r<=2;r++)for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
      if(Math.max(Math.abs(i),Math.abs(j))!==r)continue;
      const bin=bins.get((u+i)*256+v+j);
      if(!bin)continue;
      for(const {x,y,z,s} of bin){
        if((x-camera.x)**2+(y-camera.y)**2+(z-camera.z)**2>radius*radius)continue;
        packed.setXYZW(n++,x,y,z,s);
        if(n===capacity)break outer;
      }
    }
    mesh.visible=n>0;g.instanceCount=n;
    if(n){
      packed.clearUpdateRanges();
      packed.addUpdateRange(0,n*4);packed.needsUpdate=true;
    }
  };
}

/** Three flowering stems with bent leaves and a ring of folded petals
 * replace five unconnected flat flowers, at the same triangle budget. */
function crocus(hue){
  const {vertex,idx,finish}=geometry(),R=new Rand(383);
  const stem=new T.Color(0x648545), petal=new T.Color(hue);
  const edge=petal.clone().lerp(new T.Color(0xfff2df),.62);
  const pollen=new T.Color(0xffbb46).multiplyScalar(1.8);
  for(let i=0;i<3;i++){
    const a=i*2.4, x=Math.sin(a)*.26,z=Math.cos(a)*.26,h=R.r(.29,.58);
    for(const angle of [a,a+1.571]){
      const c=Math.cos(angle),s=Math.sin(angle);
      const b=vertex(.3*x-c*.014,-.084,.3*z-s*.014,stem,a);
      vertex(.3*x+c*.014,-.084,.3*z+s*.014,stem,a);
      vertex(x-c*.01,h,z-s*.01,stem,a);vertex(x+c*.01,h,z+s*.01,stem,a);
      idx.push(b,b+1,b+2,b+1,b+2,b+3);
      const l=vertex(.43*x,.13*h,.43*z,stem,angle);
      for(const v of [-1,0,1])
        vertex(x*.67+c*.11-s*.039*v,h*(v===0?.57:.52),z*.67+s*.11+c*.039*v,
          new T.Color(v===0?0xaace66:0x559350),angle+v);
      vertex(x+c*.23,h*.67,z+s*.23,new T.Color(0x9ebd54),angle);
      for(const j of [0,1,2,0,2,3,1,4,2,2,4,3])idx.push(l+j);
    }
    for(let j=0;j<6;j++){
      const q=a+j*Math.PI/3,c=Math.cos(q),s=Math.sin(q);
      const b=vertex(x,h,z,pollen,q,.31);
      for(const v of [-1,0,1]){
        vertex(x+.10*c-.055*s*v,h+(v===0?.045:.072),z+.10*s+.055*c*v,
          v===0?petal:edge,q+v*.8);
      }
      vertex(x+.152*c,h+.096,z+.152*s,edge,q);
      for(const k of [0,1,2,0,2,3,1,4,2,2,4,3])idx.push(b+k);
    }
  }
  return finish();
}

return {meadow,crocus};
})();
const {SPOTS,petal,lotusRing,buildLandmarks,riverLotus} = (() => {
/** Composed set pieces: colossal guardians, pavilions, shrines, ruins, gate towers, carved lane borders and river lotus. */









const TAU = Math.PI * 2;
/** solid pockets between lanes (see walkSdf) : [x, z, kind, radius, facing] */
const SPOTS = [
  [-46, -32, 'guard', 3, 0.5, 'lingxiao', 'Sword_Idle', 0.2], [46, 32, 'guard', 3, -0.5, 'xuanming', 'Sword_Idle', 0.2], [-30.5, -47.5, 'guard', 2.6, 0.2, 'zhenyue', 'Sword_Idle', 0.3], [30.5, 47, 'guard', 2.6, 0, 'lingxi', 'Idle_Loop', 0.4],
  [-25, -8.5, 'pavilion', 3, 0], [25, 8, 'pavilion', 3, 0], [-10.5, -46, 'shrine', 3, 0], [11, 46, 'shrine', 3, 0], [-46, -10.5, 'stupa', 2.6, 0], [46, 10.5, 'stupa', 2.6, 0], [-10, -25, 'spirit', 3.2, 0], [10, 25, 'spirit', 3.2, 0],
  [-14.5, 1, 'stele', 2, 0.4], [14.5, -1, 'stele', 2, 0.4], [-1, 14.5, 'ruin', 2, 0], [1, -14.5, 'ruin', 2, 1], [-20, 33, 'ruin', 2, 2], [20, -33, 'ruin', 2, 0.6], [-33, 20, 'stele', 2, 0.2], [33, -20, 'stele', 2, 0.2], [-8, 47, 'stele', 2, 0], [8, -47, 'ruin', 2, 0.5], [-47, 8, 'ruin', 2, 0.2], [47, -8, 'stele', 2, -0.3],
];
/** bakes a posed hero into a static stone sculpture, about `h` units tall, feet at the origin */
function sculpt(id, clip, t, h) {
  const parts = [];
  parts.push(lathe([[0, 0], [0.56, 0], [0.5, 0.42], [0.36, 0.96], [0.3, 1.28], [0.41, 1.44], [0.24, 1.54], [0.14, 1.57], [0, 1.57]], 18));
  const shoulders = new T.SphereGeometry(0.4, 14, 9); shoulders.scale(1.06, 0.5, 0.62); shoulders.translate(0, 1.42, 0);
  const head = new T.SphereGeometry(0.19, 16, 12); head.translate(0, 1.7, 0);
  const bun = new T.ConeGeometry(0.13, 0.24, 10); bun.translate(0, 1.92, -0.02);
  parts.push(shoulders, head, bun);
  for (const s of [-1, 1]) { const arm = new T.CapsuleGeometry(0.1, 0.68, 4, 8); arm.rotateZ(s * 0.2); arm.translate(s * 0.45, 1.11, 0.06); parts.push(arm); }
  const blade = new T.BoxGeometry(0.06, 1.5, 0.16); blade.translate(0.62, 0.9, 0.14);
  const guard = new T.BoxGeometry(0.32, 0.07, 0.12); guard.translate(0.62, 1.44, 0.14);
  const hilt = new T.CylinderGeometry(0.05, 0.05, 0.45, 8); hilt.translate(0.62, 1.68, 0.14);
  parts.push(blade, guard, hilt);
  const merged = U.mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  const k = h / 2.02; merged.scale(k, k, k);
  return merged;
}
/** curved lotus petal, base at origin, opening outward (+z) */
function petal(len, w, curl = 0.5, up = 1) { const nu = 4, nv = 6, pos = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = j / nv, u = (i / nu) * 2 - 1, W = w * Math.sin(Math.pow(v, 0.7) * Math.PI * 0.86 + 0.28) * (1 - v * 0.1), a = v * curl * 1.6; pos.push(u * W, Math.sin(a + up) * len * v, Math.cos(a + up) * len * v - u * u * W * 0.35); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); const back = idx.slice(); for (let i = 0; i < idx.length; i += 3) back.push(idx[i], idx[i + 2], idx[i + 1]); const G = new T.BufferGeometry(); g.setIndex(back); const f = g.toNonIndexed(); f.computeVertexNormals(); G.copy(f); return G; }
function lotusRing(B, key, m, n, r, len, w, o = {}) { const g = petal(len, w, o.curl ?? 0.5, o.up ?? 0.5); for (let i = 0; i < n; i++) B.add(key, g, mul(m, place(0, 0, 0, ((i + (o.off || 0)) / n) * TAU), place(0, 0, r)), o.tint ?? 0xffffff); }
const KIND = {
  guard(B, m, s) { B.add('block', prism(8, 2.7, 2.5, 1), mul(m, place(0, 0.1, 0)), 0xc8ccbc); B.add('marble', prism(8, 2.2, 2.1, 0.7), mul(m, place(0, 0.9, 0)), 0xd4d6c8); B.add('bronze', prism(8, 2.18, 2.18, 0.12), mul(m, place(0, 1.2, 0))); lotusRing(B, 'sand', mul(m, place(0, 0.55, 0)), 12, 1.9, 0.9, 0.42, { up: 0.5, tint: 0xdadccb }); B.add('stone', sculpt(s[5], s[6], s[7], 5), mul(m, place(0, 1.25, 0)), 0xffffff); for (const a of [0.8, -0.8]) lantern(B, mul(m, place(Math.sin(a) * 3, -0.1, Math.cos(a) * 3, 0, 0.9)), 'glowG'); },
  pavilion(B, m) { pavilionLights(B,m); B.add('block', prism(6, 2.9, 2.75, 0.8), mul(m, place(0, 0.1, 0))); B.add('marble', prism(6, 2.6, 2.6, 0.2), mul(m, place(0, 0.58, 0))); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; column(B, mul(m, place(Math.sin(a) * 2.1, 0.65, Math.cos(a) * 2.1)), 2.7, 0.14); const b = a + TAU / 12; B.add('lacquer', box(2.1, 0.22, 0.1), mul(m, place(Math.sin(b) * 1.82, 3.05, Math.cos(b) * 1.82, b))); B.add('gold', box(1.5, 0.1, 0.12), mul(m, place(Math.sin(b) * 1.82, 2.82, Math.cos(b) * 1.82, b))); if (i) B.add('wood', box(1.9, 0.08, 0.28), mul(m, place(Math.sin(b) * 1.82, 1.1, Math.cos(b) * 1.82, b))); } octRoof(B, mul(m, place(0, 3.35, 0)), 3.1, 0.9, { n: 6, key: 'roofG', up: 0.66, top: 1.1, carved:true }); B.add('lacquer', prism(6, 1.05, 1.05, 0.6), mul(m, place(0, 4.35, 0))); octRoof(B, mul(m, place(0, 4.65, 0)), 1.75, 1.1, { n: 6, key: 'roofG', up: 0.47, carved:true }); B.add('gold', lathe([[0, 0], [0.2, 0.08], [0.1, 0.25], [0.2, 0.45], [0.04, 0.75], [0, 1.1]], 10), mul(m, place(0, 5.7, 0))); B.add('marble', cyl(0.5, 0.3, 0.6, 12), mul(m, place(0, 0.95, 0))); B.add('glowG', new T.SphereGeometry(0.2, 10, 8), mul(m, place(0, 2.4, 0))); },
  shrine(B, m) {
    // A pair of raised silk screens flank the altar. The upper transom
    // emblems and copper sill are visible even in a wide battle shot.
    for(const x of [-1.15,0,1.15]){
      const at=(...a)=>mul(m,place(x,0,0),place(...a));
      for(const side of [-1,1]){
        B.add('gold',box(.041,1.52,.111,.01),at(.377*side,1.7,.641));
        B.add('lacquer',box(.93,.089,.197,.01),at(0,1.7+side*.715,.621));
        B.add('gold',box(.949,.042,.207,.01),at(0,1.7+side*.756,.621));
      }
      B.add('gold',box(.249,.249,.136,.01),at(0,2.685,.63,0,1,0,.785));
      B.add('roofB',box(.182,.182,.168,.01),at(0,2.685,.654,0,1,0,.785));
      B.add('glowG',new T.OctahedronGeometry(.077),at(0,2.685,.745));
    }
    for(const x of [-1.9,-.75,.75,1.9]) bracket(B,mul(m,place(x,3.09,1.15)),'roofB','glowG',Math.abs(x)>1.5);
    for(const x of [-1.9,1.9]) aureole(B,mul(m,place(x,2.19,1.79)),'glowG',2.04);
    B.add('block', box(5, 1, 3.6, 0.1), mul(m, place(0, 0.2, 0))); for (let i = 0; i < 3; i++) B.add('marble', box(1.6, 0.22, 0.4), mul(m, place(0, 0.15 + i * 0.2, 2.3 - i * 0.25))); for (const x of [-1.9, -0.75, 0.75, 1.9]) for (const z of [-1.1, 1.1]) column(B, mul(m, place(x, 0.7, z)), 2.3, 0.13); B.add('lacquer', box(3.6, 2.2, 1.7, 0.03), mul(m, place(0, 1.8, -0.25)), 0xf0d8c8); for (const x of [-1.15, 0, 1.15]) { shade(B,'glowG',new T.PlaneGeometry(.7,1.3),mul(m,place(x,1.7,.619)),4,true); for (const q of [-0.2, 0, 0.2]) B.add('wood', box(0.04, 1.3, 0.07,.01), mul(m, place(x + q, 1.7, 0.65))); } B.add('gold', box(4.3, 0.14, 2.7), mul(m, place(0, 3.02, 0))); roof(B, mul(m, place(0, 3.15, 0)), 4.6, 3, 1.35, { key: 'roofB', over: 1, ridge: 0.5, up: 0.5 }); for (const x of [-2.2, 2.2]) lantern(B, mul(m, place(x, -0.1, 2.9, 0, 0.85)), 'glowG'); B.add('bronze', lathe([[0, 0], [0.4, 0], [0.5, 0.25], [0.35, 0.5], [0.45, 0.62], [0, 0.6]], 12), mul(m, place(1.4, 0.7, 1.7))); },
  stupa(B, m) { pagoda(B, mul(m, place(0, -0.3, 0)), 1.45, 4, 'roofG'); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78; lantern(B, mul(m, place(Math.cos(a) * 2.7, -0.1, Math.sin(a) * 2.7, 0, 0.8)), 'glowG'); } },
  spirit(B, m) { const R = new Rand(7), k = []; for (let i = 0; i < 3; i++) { const o = (i / 3) * TAU; B.add('bark', tube([[Math.cos(o) * 0.9, -0.5, Math.sin(o) * 0.9], [Math.cos(o + 1) * 0.55, 1.3, Math.sin(o + 1) * 0.55], [Math.cos(o + 2.2) * 0.45, 2.8, Math.sin(o + 2.2) * 0.45], [Math.cos(o + 3) * 0.7, 4.1, Math.sin(o + 3) * 0.7]], 0.42, 16, 7, (t) => 1.5 - t), m, 0xc0a890); } for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; B.add('bark', tube([[Math.cos(a) * 0.7, 0.35, Math.sin(a) * 0.7], [Math.cos(a) * 1.6, 0.15, Math.sin(a) * 1.6], [Math.cos(a + 0.2) * 2.7, -0.4, Math.sin(a + 0.2) * 2.7]], 0.2, 8, 5, (t) => 1.2 - t * 0.8), m, 0xb09a80); } B.add('lacquer', new T.TorusGeometry(0.92, 0.07, 6, 24).rotateX(Math.PI / 2), mul(m, place(0, 1.15, 0))); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = R.r(1.3, 2.4), y = R.r(2.4, 3.6); B.add('wood', box(0.02, 1.2, 0.02, 0.005), mul(m, place(Math.cos(a) * d, y + 0.7, Math.sin(a) * d))); B.add('glowG', new T.SphereGeometry(0.17, 8, 7).scale(1, 1.2, 1), mul(m, place(Math.cos(a) * d, y, Math.sin(a) * d)), 0xffb060); B.add('gold', cyl(0.1, 0.1, 0.05, 8), mul(m, place(Math.cos(a) * d, y + 0.2, Math.sin(a) * d))); } void k; },
  stele(B, m) { B.add('block', box(1.9, 0.5, 1.2, 0.1), mul(m, place(0, 0.1, 0))); B.add('marble', box(1.5, 0.35, 0.9, 0.06), mul(m, place(0, 0.5, 0))); B.add('marble', box(1.05, 2.5, 0.34, 0.06), mul(m, place(0, 1.9, 0, 0, 1, -0.04)), 0xb6c0b4); for (let i = 0; i < 5; i++) B.add('glowB', box(i % 2 ? 0.34 : 0.22, 0.05, 0.02, 0.005), mul(m, place((i % 3 - 1) * 0.12, 1.2 + i * 0.32, 0.19))); B.add('marble', box(1.35, 0.5, 0.5, 0.14), mul(m, place(0, 3.25, 0))); B.add('bronze', new T.TorusGeometry(0.2, 0.06, 6, 16), mul(m, place(0, 3.27, 0.26))); for (const s of [-1, 1]) B.add('crysB', crystalGeo(0.16, 0.9), mul(m, place(s * 1.15, -0.1, 0.35, 0, 1, 0.2, -s * 0.3))); },
  ruin(B, m) { const H = [2.9, 1.2, 2.2, 0.7]; H.forEach((h, i) => { const a = (i / 4) * TAU + 0.6, x = Math.cos(a) * 1.5, z = Math.sin(a) * 1.5; B.add('marble', lathe([[0, 0], [0.48, 0], [0.48, 0.25], [0.34, 0.36], [0.3, h], [0, h + 0.06]], 12), mul(m, place(x, -0.1, z, i, 1, 0, i === 0 ? 0.05 : 0)), 0xd0d4c4); if (!i) B.add('marble', box(0.95, 0.3, 0.95, 0.06), mul(m, place(x, h, z, 0.2, 1, 0.1)), 0xd0d4c4); }); B.add('marble', cyl(0.3, 0.32, 2.2, 12), mul(m, place(0.2, 0.2, 0.2, 0.7, 1, 0, 1.5)), 0xb8bfa6); B.add('block', box(2.6, 0.3, 2.2, 0.08), mul(m, place(0, -0.05, 0, 0.3, 1, 0.05))); B.add('crysG', crystalGeo(0.2, 1.1), mul(m, place(-0.5, 0, -0.4, 0, 1, 0.2, 0.3))); B.add('crysG', crystalGeo(0.13, 0.7), mul(m, place(-0.8, 0, -0.1, 0, 1, -0.2, 0.4))); },
};
/** paired gate tower standing beside a lane where it leaves the base */
function gateTower(B, m, team) { const k = team ? 'roofR' : 'roofB', g = team ? 'glowR' : 'glowB', st = team ? 0xd8c2ac : 0xffffff; B.add('block', prism(4, 1.75, 1.5, 1.4, Math.PI / 4), mul(m, place(0, 0.5, 0)), st); B.add('gold', prism(4, 1.56, 1.56, 0.1, Math.PI / 4), mul(m, place(0, 1.2, 0))); B.add('marble', prism(4, 1.3, 1.0, 2.4, Math.PI / 4), mul(m, place(0, 2.4, 0)), st); for (let i = 0; i < 4; i++) { const q = mul(m, place(0, 0, 0, (i / 4) * TAU)); B.add(g, box(0.16, 1.3, 0.05), mul(q, place(0, 2.4, 0.83, 0, 1, -0.085))); for (const s of [-1, 1]) B.add('gold', box(0.05, 1.6, 0.07), mul(q, place(s * 0.22, 2.4, 0.82, 0, 1, -0.085))); B.add('gold', box(0.6, 0.08, 0.1), mul(q, place(0, 3.25, 0.76))); } roof(B, mul(m, place(0, 3.65, 0)), 1.9, 1.9, 0.7, { key: k, over: 0.8, ridge: 0.5, up: 0.4 }); B.add('lacquer', box(1, 0.7, 1), mul(m, place(0, 4.45, 0))); roof(B, mul(m, place(0, 4.85, 0)), 1.3, 1.3, 0.8, { key: k, over: 0.6, ridge: 0.3, up: 0.35 }); B.add(team ? 'crysR' : 'crysB', crystalGeo(0.16, 0.7), mul(m, place(0, 5.75, 0))); }
function pavilionLights(B,m) {
  const jade=0xaed5b9;
  for(let i=0;i<6;i++){
    const angle=(i+.5)*TAU/6;
    const at=(...v)=>mul(m,place(0,0,0,angle),place(...v));
    // Backlit lattice transom and the lower guard panels.
    shade(B,'glowG',new T.PlaneGeometry(.57,.39),at(0,4.44,.948),3,true);
    for(const s of [-1,0,1]) B.add('gold',box(.046,.41,.058,0),at(.185*s,4.44,.952));
    if(i%2===0){
      B.add('jade',box(1.84,.27,.126,.02),at(0,.893,1.82),jade);
      for(const d of [-1,1]){
        B.add('gold',box(.077,.24,.15,0),at(d*.31,.894,1.82,.27));
      }
    }
    if(i%2===1) aureole(B,at(0,2.68,2.96,-angle),'glowG',2.06);
  }
  B.add('gold',prism(6,2.71,2.66,.071),mul(m,place(0,.48,0)));
  B.add('jade',prism(6,1.25,1.27,.124),mul(m,place(0,4.282,0)),jade);
  const center=(...v)=>mul(m,place(...v));
  B.add('gold',prism(8,.312,.231,.122),center(0,2.142,0));
  B.add('jade',prism(8,.271,.357,.094),center(0,2.216,0));
  B.add('gold',prism(8,.334,.269,.129),center(0,2.644,0));
  B.add('gold',prism(6,.025,.021,.731),center(0,2.989,0));
  shade(B,'glowG',lathe([[.288,2.197],[.376,2.379],[.351,2.567],[.299,2.647]],10),m,10);
  for(let i=0;i<6;i++){
    const mount=mul(m,place(0,0,0,i*TAU/6));
    B.add('gold',box(.066,.084,2.16,.01),mul(mount,place(0,3.231,1.159)));
    B.add('gold',box(.18,.034,.369,.01),mul(mount,place(0,.699,.789)));
    B.add('jade',prism(6,.157,.09,.083),mul(mount,place(0,.742,1.024)));
  }
  aureole(B,mul(m,place(0,2.42,.1)),'glowG',4);
  B.add('glowG',crystalGeo(.16,.48),mul(m,place(0,6.12,0)));
  aureole(B,mul(m,place(0,6.2,.1)),'glowG',2.02);
}

// The eight crystals already present at each fountain are the centrepieces.
// Each foot follows the heightfield separately at the cliff-facing edge.
function fountainSettings(B) {
  FOUNTAINS.forEach((f,team)=>{
    const key=team?'redGlaze':'blueGlaze', glow=team?'glowR':'glowB';
    for(let i=0;i<8;i++){
      const a=i/8*6.283+.39, x=f.x+Math.cos(a)*6.6, z=f.z+Math.sin(a)*6.6;
      const y=groundY(x,z), at=(...v)=>mul(place(x,y,z),place(...v));
      B.add(key,lathe([[.84,-.12],[.91,.038],[.79,.21],[.77,.29]],8),at(0,0,0,a));
      B.add('gold',prism(8,.842,.857,.049),at(0,.156,0,a));
      B.add('gold',prism(8,.707,.716,.076),at(0,.401,0,a));
      B.add('gold',prism(8,.498,.52,.058),at(0,.637,0,a));
      const frame=at(0,.14,0,a,1,Math.sin(a)*.22,-Math.cos(a)*.22);
      const level=i%2?1.19:.93;
      for(let n=0;n<5;n++){
        const m=mul(frame,place(0,0,0,n*TAU/5,[1,level,1]));
        B.add('gold',tube([[0,.35,.29],[0,.53,.42],[0,.951,.47],[0,1.33,.29]],.064,7,5,t=>1.25-.9*t),m);
        B.add(glow,prism(5,.044,.064,.144),mul(m,place(0,.83,.467)));
      }
      B.add('gold',new T.TorusGeometry(.419,.038,5,24).rotateX(Math.PI/2),mul(frame,place(0,.64*level,0)));
      B.add('gold',new T.TorusGeometry(.324,.019,4,24).rotateX(Math.PI/2),mul(frame,place(0,1.21*level,0)));
      aureole(B,at(0,1.12,.09),glow,2.91);
    }
  });
}
function buildLandmarks(B) {
  fountainSettings(B);
  for (const s of SPOTS) { const [x, z, k, , ry] = s; KIND[k](B, place(x, groundY(x, z) - 0.15, z, ry), s); }
  BASES.forEach((b, t) => { const dirs = t ? [[-22, -3], [-1, 1], [3, 22]] : [[-3, -22], [1, -1], [22, 3]]; for (const [dx, dz] of dirs) { const a = Math.atan2(dz, dx), o = Math.asin(8.3 / 20); for (const s of [-1, 1]) { const q = a + s * o, x = b.x + Math.cos(q) * 20.6, z = b.z + Math.sin(q) * 20.6; if (walkSdf(x, z) < 0.35 || Math.max(Math.abs(x), Math.abs(z)) > HALF) continue; gateTower(B, place(x, groundY(x, z) - 0.5, z, -a + Math.PI / 2, 0.95), t); } } });
}
/** lotus leaves and blossoms resting on the calm water near the banks */
function riverLotus(put, group, atlas) {
  const R = new Rand(61), leaf = [], fl = []; for (let i = 0; i < 5200; i++) { const x = R.r(-HALF, HALF), z = R.r(-HALF, HALF), rd = riverDist(x, z); if (rd > RIVER_HW - 0.5 || rd < RIVER_HW - 3.1 || laneDist(x, z) < 1 || pitDist(x, z) < 1.2 || groundY(x, z) > WATER_Y - 0.22 || fbm(x * 0.2 + 3, z * 0.2, 2) < 0.47) continue; if (CAMPS.some((c) => Math.hypot(c.x - x, c.z - z) < 3.4)) continue; leaf.push({ x, z, y: WATER_Y + 0.03 + R.r(0, 0.03), s: R.r(0.35, 0.85), ry: R.r(0, 6.28), c: R.pick([0xffffff, 0xe4f2dc, 0xf0e8cc]) }); if (R.n() < 0.2) fl.push({ x: x + 0.3, z, y: WATER_Y + 0.05, s: R.r(0.5, 0.95), ry: R.r(0, 6) }); }
  const g = new T.CircleGeometry(1, 36, 0.16, TAU - 0.32); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)); const a=Math.atan2(p.getZ(i),p.getX(i));
    p.setY(i, r*r*(.082+.029*Math.sin(a*5.)+.014*Math.sin(a*11.)));
    p.setX(i,p.getX(i)*(1.+.036*Math.sin(a*8))); } g.computeVertexNormals(); const P = [], c1 = new T.Color(), add = (n, l, w, up, off, a, b) => { for (let i = 0; i < n; i++) { const q = petal(l, w, 0.35, up); q.applyMatrix4(place(0, 0, 0, ((i + off) / n) * TAU)); const y = q.attributes.position, col = []; for (let k = 0; k < y.count; k++) { const t = Math.min(1, Math.hypot(y.getX(k), y.getY(k), y.getZ(k)) / l); c1.set(a).lerp(new T.Color(b), t); col.push(c1.r, c1.g, c1.b); } q.setAttribute('color', new T.Float32BufferAttribute(col, 3)); P.push(q); } }; add(8, 0.5, 0.15, 0.25, 0, 0xffffff, 0xe59ab8); add(7, 0.44, 0.13, 0.7, 0.5, 0xffffff, 0xff9cc4); add(5, 0.34, 0.1, 1.1, 0.2, 0xfff6d0, 0xffc0dc);
  const c=document.createElement('canvas');
  c.width=c.height=256;
  const ctx=c.getContext('2d'), grad=ctx.createRadialGradient(128,128,1,128,128,131);
  grad.addColorStop(0,'#dae58d');
  grad.addColorStop(.08,'#a3bf72');
  grad.addColorStop(.35,'#53966e');
  grad.addColorStop(.8,'#357664');
  grad.addColorStop(.93,'#55884d');
  grad.addColorStop(.99,'#b1c672');
  ctx.fillStyle=grad;
  ctx.fillRect(0,0,256,256);
  ctx.translate(128,128);
  for(let i=0;i<16;i++){
    ctx.rotate(TAU/16);
    ctx.lineWidth=1.6;
    ctx.strokeStyle='rgba(215,242,150,.54)';
    ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(60,5,127,0);ctx.stroke();
    for(let j=1;j<=6;j++) for(const d of [-1,1]) {
      const x=16*j;
      ctx.strokeStyle='rgba(185,232,154,.31)';
      ctx.lineWidth=.9;
      ctx.beginPath();ctx.moveTo(x,2);ctx.lineTo(x+22,d*(6+x*.16));ctx.stroke();
    }
  }
  const leafMap=new T.CanvasTexture(c);
  leafMap.colorSpace=T.SRGBColorSpace;
  leafMap.anisotropy=4;
  if (atlas) for (const o of leaf) atlas.stamp(o.x,o.z,o.s*1.55,.68,0,.49);
  put(group, [[g, new T.MeshStandardMaterial({ map:leafMap, roughness:.48, side:T.DoubleSide })]], leaf, { chunk: 40, cast: false }); put(group, [[U.mergeGeometries(P), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, emissive: 0xff80b0, emissiveIntensity: 0.12 })]], fl, { chunk: 40, cast: false });
}
void shared; void smooth; void LANES;

return {SPOTS,petal,lotusRing,buildLandmarks,riverLotus};
})();
const {borderGardens} = (() => {
/** Low planting along the contour of each island and on the waterline.
 * The capsule-shaped cover used for stealth lives in foliage.js. Everything
 * here stays below that silhouette and outside the running surface. */





const TAU = 2*Math.PI;
function plant(seed, flower) {
  const rand = new Rand(seed);
  const positions = [], colors = [], indices = [], normals = [];
  function vertex(x, y, z, color, angle) {
    positions.push(x,y,z);
    colors.push(color.r,color.g,color.b);
    normals.push(.48*Math.cos(angle), .88, .48*Math.sin(angle));
  }
  // Fold each leaf along its middle. A dark base, pale rib and differently
  // angled sides keep the leaves distinct when viewed from the overhead camera.
  for (let j=0; j<11; j++) {
    const a=j*2.399+rand.r(-.45,.45), c=Math.cos(a), s=Math.sin(a);
    const spread=rand.r(.32,.68), h=rand.r(.35,.68)+.32-spread*.48, w=rand.r(.064,.108);
    const bottom = new T.Color(0x0a2424);
    const tip = new T.Color(rand.pick([0x8eac60,0x468b74,0x75ad63,0x81994f]));
    const i = positions.length / 3;
    vertex(c*.03,-.09,s*.03,bottom,a);
    for (const v of [-1,0,1]) {
      const u = .38*spread;
      const col = bottom.clone().lerp(tip, v===0?.77:v>0?.43:.26);
      vertex(c*u-s*w*v,h*.88+(v===0?.047:0),s*u+c*w*v,col,a+v*.82);
    }
    vertex(c*spread,h*.7,s*spread,tip,a);
    indices.push(i,i+1,i+2, i,i+2,i+3, i+1,i+2,i+4, i+2,i+3,i+4);
  }
  // Paired sprays of flowers arranged along a stem with darker calyxes.
  if (flower) for(let k=0;k<2;k++) {
    const a=k*TAU/2+.4, c=Math.cos(a), s=Math.sin(a), h=rand.r(.64,.89);
    const first = positions.length/3;
    for(const t of [0,1]) for (const v of [-1,1]) {
      vertex(t*c*.24-s*.018*v, h*t-.04, t*s*.24+c*.018*v, new T.Color(0x69915e),a);
    }
    indices.push(first,first+1,first+2,first+1,first+3,first+2);
    for(let f=0; f<6; f++) {
      const t=.58+.075*f, b=f*2.4, dx=Math.cos(b), dz=Math.sin(b);
      const x=c*.24*t, y=h*t-.04, z=s*.24*t, len=.15-.012*f, w=len*.53;
      const i=positions.length/3, tip=new T.Color(0xffdbc7);
      vertex(x,y,z,new T.Color(0xb44679),b);
      for(const v of [-1,1]) vertex(x+dx*len*.76-dz*w*v,y+.026,z+dz*len*.76+dx*w*v,new T.Color(0xf690a2),b);
      vertex(x+dx*len,y+len*.74,z+dz*len,tip,b);
      indices.push(i,i+1,i+2,i+1,i+2,i+3);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  return g;
}

// Faceted, slightly broken ledges with a moss-coloured lip and a dark lower
// course. The same few shapes are turned, sunk and scaled at varying heights.
function shale() {
  const g=new T.IcosahedronGeometry(1,1);
  const p=g.attributes.position, col=[], c=new T.Color();
  const moss = new T.Color(0x547b44), quartz = new T.Color(0x8d9293);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const n=Math.sin(x*9+y*13+z*24)*.06+Math.cos(x*3-y*6+z*7)*.13;
    p.setXYZ(i,x*(1.+n+.12*y),.68*y+.16*x+.04*z+n,.78*z*(.98+n));
    c.set(0x424d52).lerp(quartz,.4+y*.55);
    if(y>.34)c.lerp(moss,.51+n);
    col.push(c.r,c.g,c.b);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.computeVertexNormals();
  return g;
}

function borderGardens(put, target, atlas, material) {
  const R=new Rand(9238), stone=[], garden=[[],[]];
  function plantAt(x,z,scale,flower,angle=0) {
    const y=groundY(x,z);
    garden[flower?1:0].push({x,z,y:y-.075,s:scale,rx:angle,ry:R.n()*TAU,
      c:R.pick([0xffe2f2,0x99e8ed,0xf5f8cd,0xc2fbff])});
    atlas?.stamp(x,z,scale*.93,.52);
  }
  function rockAt(x,z,scale,h) {
    const y=groundY(x,z)-h*scale*.33;
    stone.push({x,y,z,s:scale,sy:h,ry:R.n()*TAU,rx:R.r(-.24,.24),
      c:R.pick([0xf3f3db,0xf0f3ff,0xcad5db,0xeef0f1])});
    atlas?.stamp(x,z,scale*1.48,.63,0,.22);
  }
  // Sparse ledges grow together in drifts, with low plants rooted beside
  // them. Keep the central part of all paths clear.
  for(let i=0;i<27500;i++){
    const x=R.r(-HALF,HALF), z=R.r(-HALF,HALF), d=walkSdf(x,z);
    if (d<-.86 || d>1.78 || Math.abs(x)>HALF-1.3 || Math.abs(z)>HALF-1.3) continue;
    const density=fbm(x*.23,z*.23+29,2);
    if (density<.35 || R.n()>density+.18 || bushAt(x,z)) continue;
    if (d>.36 && d<1.32) {
      const scale=R.r(.58,1.26);
      rockAt(x,z,scale,R.r(.84,1.32));
      // Arm each exposed shelf with a smaller offset ledge, a tuft of
      // roots and the occasional flush of blossoms above the lip.
      const a=R.n()*TAU;
      const u=x+Math.cos(a)*scale*.6, v=z+Math.sin(a)*scale*.6;
      if(walkSdf(u,v)>.14 && laneDist(u,v)>-.1){
        if(R.n()<.57) rockAt(u,v,scale*R.r(.44,.66),R.r(.81,1.32));
        else plantAt(u,v,scale*.89,R.n()>.6,R.r(-.7,.7));
      }
      continue;
    }
    if ((d<.15||d>1.32) && baseDist(x,z)>-1.5 && groundY(x,z)>WATER_Y-.08) {
      plantAt(x,z,R.r(.54,1.05),density>.59 && R.n()<.64);
      if (density>.54 && laneDist(x,z)>.7){
        for(let j=0;j<3;j++){
          const u=x+R.r(-.54,.54),v=z+R.r(-.56,.56);
          if(groundY(u,v)>WATER_Y && !bushAt(u,v))
            plantAt(u,v,R.r(.4,.8),R.n()<.38,R.r(-.26,.26));
        }
      }
    }
  }
  // Islands of bank planting instead of a solid line at a fixed distance.
  // A few half-submerged stones continue each drift into the shallows.
  for(let side of [-1,1]) for(let t=-94;t<94;t+=R.r(1.3,3.5)){
    if(R.n()<.14) continue;
    for(let j=0;j<13;j++){
      const v=t+R.r(-1.6,1.6), u=riverOffset(v)+side*(RIVER_HW+R.r(-1.64,.21));
      const x=(v+u)*Math.SQRT1_2, z=(v-u)*Math.SQRT1_2;
      if (laneDist(x,z)<.33 || pitDist(x,z)<.16 || bushAt(x,z)) continue;
      const y=groundY(x,z);
      if(y<WATER_Y-.21)continue;
      if (y<WATER_Y-.04 || R.n()<.56) rockAt(x,z,R.r(.19,.57),R.r(.6,1.1));
      else plantAt(x,z,R.r(.47,.93),R.n()<.38);
    }
  }
  // Small beds on safer shoulders, with distinct gaps between them.
  for (let i=0;i<4900;i++){
    const x=R.r(-HALF,HALF), z=R.r(-HALF,HALF);
    if(walkSdf(x,z)>-1 || fbm(x*.18+32,z*.18,2)<.61 ||
       laneDist(x,z)<.4 || riverDist(x,z)<RIVER_HW+.5 || baseDist(x,z)<1 || pitDist(x,z)<1 || bushAt(x,z)) continue;
    for(let j=0;j<6;j++){
      const u=x+R.r(-.75,.75), v=z+R.r(-.76,.76);
      if (laneDist(u,v)>.31 && !bushAt(u,v)) plantAt(u,v,R.r(.51,.9),j<4,R.r(-.32,.32));
    }
  }
  put(target,[[shale(), AS.pbr('cliff',{color:new T.Color(4.6,4.8,6.5),vertexColors:true,ns:.78})]],stone,{chunk:24,cast:false});
  garden.forEach((list,i)=>put(target,[[plant(100+i,i),material]],list,{chunk:24,cast:false}));
}

return {borderGardens};
})();
const {leafTexture,woodGeometry,barkMaterial} = (() => {
/** Canopy sprays painted once, with connected twigs, venation, cupped
 * petals, stamens and small buds. All colour stops are in sRGB. */




function leafTexture(kind) {
  const bloom = kind === 'sakura', pine = kind === 'pine';
  const R = new Rand(pine ? 73 : bloom ? 55 : 67);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = bloom ? 1024 : 768;
  const g = canvas.getContext('2d');
  g.translate(canvas.width / 2, canvas.height / 2);
  g.scale(canvas.width / 512, canvas.width / 512);
  const line=(x,y,u,v,w,color)=>{
    g.strokeStyle=color;g.lineWidth=w;
    g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
  };
  const leaf=(x,y,a,l,w)=>{
    g.save();g.translate(x,y);g.rotate(a);
    const fill=g.createLinearGradient(0,-w*.5,0,w*.6);
    fill.addColorStop(0,bloom?'#e6bc86':'#d9e693');
    fill.addColorStop(.48,bloom?'#a78965':'#99c686');
    fill.addColorStop(.5,bloom?'#74595a':'#548275');
    fill.addColorStop(1,bloom?'#ccb581':'#acd484');
    g.fillStyle=fill;g.beginPath();g.moveTo(0,0);
    g.bezierCurveTo(l*.29,-w,l*.51,-w*.47,l,-w*.19);
    g.bezierCurveTo(l*.6,w*.68,l*.29,w*.74,0,0);g.fill();
    line(0,0,l*.87,-w*.1,.72,'#f8ffa3bd');
    if(!pine)for(let i=0;i<4;i++){
      const p=.15+i*.14;
      for(const s of [-1,1])line(p*l,-p*w*.1,(p+.19)*l,w*(.36*s-.05),.55,'#efecbb80');
    }
    g.restore();
  };
  function flower(x,y,r) {
    g.save();g.translate(x,y);g.rotate(R.r(0,6.28));
    g.scale(r,r*R.r(.58,1));
    const f=g.createRadialGradient(.08,.02,0,0,0,1.2);
    f.addColorStop(0,'#af275b');f.addColorStop(.3,'#f980a9');
    f.addColorStop(.67,R.pick(['#ffc2d9','#ffe0da','#ffcee4']));
    f.addColorStop(.96,'#fff9ec');f.addColorStop(1,'#ffe2e8');
    for(let i=0;i<5;i++){
      g.rotate(1.2566);g.fillStyle=f;
      g.beginPath();g.moveTo(0,0);
      g.bezierCurveTo(.69,-.84,1.46,-.36,1.04,0);
      g.bezierCurveTo(1.39,.43,.5,.71,0,0);
      g.fill();
      line(.1,0,.91,.04,.024,'#fff2ea98');
      line(.17,0,.75,-.2,.019,'#d8448080');
      line(.16,0,.78,.21,.015,'#db729188');
      line(0,0,.33,.05,.034,'#fffbc7');
      g.fillStyle='#fff09e';g.beginPath();g.arc(.33,.05,.065,0,6.284);g.fill();
    }
    g.restore();
  }
  for(let i=0;i<(pine?23:16);i++){
    const a=i*2.4+R.r(-.16,.16),l=R.r(126,pine?212:198);
    g.save();g.rotate(a);g.globalAlpha=1;
    const k=R.r(-.2,.2);
    line(0,0,l,l*k,2.7,pine?'#574a45':'#754953');
    for(let j=0;j<(pine?22:9);j++){
      const t=(j+1)/ (pine?23:10),x=t*l,y=k*x;
      for(const s of [-1,1]){
        const dir=s*R.r(.4,1.43);
        if(!bloom || R.n()<.27)
          leaf(x,y,dir,pine?R.r(17,37):R.r(36,57),pine?R.r(4.1,8.7):R.r(21,30));
      }
      if(!bloom)continue;
      const u=x+R.r(-7,24),v=y+R.r(-42,42);
      line(x,y,u,v,1.65,'#b96a74');
      flower(u,v,R.r(10.5,24.5));
      if(R.n()<.55)flower(x,y,R.r(8,17));
      if(j===8)flower(x+12,y,10);
    }
    g.restore();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace; texture.anisotropy=4;
  return texture;
}

// Keep bark grain parallel to the limb. Crease the silhouette around
// buttresses, blend normals at the cylindrical seam and stain the root.
function woodGeometry(g, index) {
  const {position:p,uv}=g.attributes;
  const {radialSegments:n,tubularSegments:m,path,radius}=g.parameters;
  const col=[],len=path.getLength();
  for(let i=0;i<=m;i++){
    const t=i/m,mid=path.getPointAt(t);
    for(let j=0;j<=n;j++){
      const v=i*(n+1)+j,a=(j%n)*2*Math.PI/n;
      const y=p.getY(v),flute=Math.cos(4*a+t*2)+.6*Math.sin(3*a-t*3+index);
      const root=1-smooth(.05,.95,y);
      const size=1+flute*(.048+root*.095)+root*.26;
      p.setXYZ(v,mid.x+(p.getX(v)-mid.x)*size,mid.y+(y-mid.y)*size,mid.z+(p.getZ(v)-mid.z)*size);
      const light=(.83+.13*flute)*(1-.37*root);
      col.push(light*(1-root*.37),light*(1+.47*root),light*(1+.24*root));
      uv.setXY(v,j/n+index*.141,(1-t)*len/Math.max(.65,radius*6.28)+index*.227);
    }
  }
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.computeVertexNormals();
  const normal=g.attributes.normal,avg=new T.Vector3(),b=new T.Vector3();
  for(let i=0;i<=m;i++){
    const v=i*(n+1);
    avg.fromBufferAttribute(normal,v).add(b.fromBufferAttribute(normal,v+n)).normalize();
    normal.setXYZ(v,avg.x,avg.y,avg.z);
    normal.setXYZ(v+n,avg.x,avg.y,avg.z);
  }
  return g;
}

function barkMaterial() {
  const mat=AS.pbr('bark',{vertexColors:true,color:0xddc8b6,ns:1.15});
  const base=mat.onBeforeCompile;
  mat.onBeforeCompile=(s,r)=>{
    base.call(mat,s,r);
    s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float tufts = texture2D(map, vMapUv*2. + .41).g;
      float moss = smoothstep(.28,.58,tufts + (vColor.g-vColor.r)*.73);
      diffuseColor.rgb = mix(diffuseColor.rgb,
        vec3(.153,.31,.093)*(.19+1.45*tufts), moss*.8);
    `);
  };
  return __cglOcclude(mat,'rootBark');
}

return {leafTexture,woodGeometry,barkMaterial};
})();
const {sprayTexture,sprayMesh} = (() => {
/** Painted plant sprays. Each fan is carried on folded strips with a fixed
 * root and a curved tip. A single instance draws the whole tussock. */


function sprayTexture(kind) {
  const reed = kind === 'reed', cane = kind === 'cane';
  const c = document.createElement('canvas');
  c.width = 384; c.height = reed ? 512 : 320;
  const g = c.getContext('2d'), R = new Rand(reed ? 931 : cane ? 434 : 627);
  const h = c.height;
  const blade = (x,y,X,Y,bow,w,tone) => {
    const mid = (x+X)*.5, height = Math.min(y,Y) - bow;
    const gradient = g.createLinearGradient(x,y,X,Y);
    gradient.addColorStop(0, '#364c51');
    gradient.addColorStop(.58, tone);
    gradient.addColorStop(1, reed ? '#f4e58d' : '#cfe68d');
    g.beginPath();
    g.moveTo(x,y);
    g.quadraticCurveTo(mid-w,height-w, X,Y);
    g.quadraticCurveTo(mid+w,height+w, x,y);
    g.fillStyle = gradient; g.fill();
    g.strokeStyle = '#dff59a80'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x,y);
    g.quadraticCurveTo(mid,height,X,Y);
    g.stroke();
  };
  const tones = ['#78a775','#99b568','#659683','#9ebe7e','#aabb6c'];
  if (cane) {
    // Curved twigs carry alternating pendant leaves. The main stem passes
    // through the centre so its attachment holds at any viewing angle.
    for(let j=0;j<6;j++){
      const s = j%2 ? -1 : 1, dy = (j/2-1)*62;
      const x = 192+s*R.r(96,138), y = 117+dy;
      g.strokeStyle='#637a3d'; g.lineWidth=3.2; g.beginPath();
      g.moveTo(192,160);g.quadraticCurveTo(192+s*92, 89+dy, x,y);g.stroke();
      for(let i=0;i<10;i++){
        const t = (i+1)*.095, X = 192+(x-192)*t, Y = 160+(y-160)*t-38*t*(1-t);
        blade(X,Y, X+s*R.r(-35,52),Y+R.r(41,108),R.r(-16,32),R.r(9,19),R.pick(tones));
      }
    }
  } else {
    for (let i=0;i<(reed?24:35);i++){
      const dx = R.r(-1,1), x = 192+dx*104;
      const X = 192+dx*148+R.r(-42,42), Y=h*R.r(.14,.6)+Math.abs(dx)*h*.18;
      blade(x,h+14,X,Y,R.r(5,40),R.r(13,28),R.pick(tones));
    }
    if (reed) {
      for(let j=0;j<2;j++){
        const x = R.r(67,307), y=R.r(96,135);
        g.beginPath();g.moveTo(192,h);g.quadraticCurveTo(x,y+80,x,y-55);
        g.strokeStyle='#97a862';g.lineWidth=3;g.stroke();
        for(let k=0;k<24;k++){
          const d=y-2.5*k;
          blade(x,d,x+(k%2?-1:1)*R.r(5,16),d-R.r(15,31),8,9,'#f5d295');
        }
      }
    }
  }
  const texture = new T.CanvasTexture(c);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

function sprayMesh(reed) {
  const R = new Rand(178), p=[], n=[], uv=[], index=[], color=[];
  const count = reed ? 8 : 4;
  for(let i=0;i<count;i++){
    const a=i*2.4, c=Math.cos(a), s=Math.sin(a);
    const spread=reed ? .37 : .18, r=spread*Math.sqrt(i/count);
    const height=(reed?1.94:.54)*R.r(.75,1.22), width=reed ? .68 : .49;
    const base=p.length/3;
    for(const t of [0,.56,1]){
      const d = r+height*t*t*R.r(.22,.42);
      for(const v of [-1,1]){
        const b=v*width*(.6+.4*t);
        p.push(c*d-s*b,height*t-.04,s*d+c*b);
        n.push(c*.45-s*v*.18,.88,s*.45+c*v*.18);
        uv.push(v*.5+.5,t);
        color.push(.28+t*.85,.47+t*.58,.72+t*.28);
      }
    }
    for(const k of [base,base+2]) index.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  const geom=new T.BufferGeometry();
  for(const [name,values] of Object.entries({position:p,normal:n,uv,color})){
    geom.setAttribute(name,new T.Float32BufferAttribute(values,name==='uv'?2:3));
  }
  geom.setIndex(index);
  return geom;
}

return {sprayTexture,sprayMesh};
})();
const {leafMat,Foliage} = (() => {
/** Instanced vegetation: canopy trees built from leaf cards with spherical normals, bamboo, pines, grass blades, bushes, petals. */













const WIND = `uniform float uTime; uniform float uWind; vec3 sway(vec3 p, vec3 o, float k){ float phase=uTime*1.3+o.x*.35+o.z*.28;
   float a=sin(phase)*.65+sin(uTime*2.7+o.x*.9-o.z*.5+p.y*.8)*.29;
   float flutter=sin(phase*3.5+p.x*5.+p.z*3.7+p.y*4.);
   p.x+=(a+.13*flutter)*k*uWind;
   p.z+=(a*.6-.18*flutter)*k*uWind;
   p.y+=.09*flutter*k*uWind; return p; }`;
function leafMat(tex, o = {}) {
  const { userK: k = .5, fade, ...options } = o;
  const m = new T.MeshStandardMaterial({ map: tex, alphaTest: 0.42, side: T.DoubleSide, roughness: 0.82, metalness: 0, vertexColors: true, ...options });
  m.shadowSide = T.DoubleSide; m.alphaToCoverage = true;
  m.onBeforeCompile = (s) => { s.uniforms.uTime = shared.time; s.uniforms.uWind = shared.wind; s.uniforms.uSun = shared.sunDir; s.uniforms.uSunC = shared.sunCol; s.uniforms.uHero = shared.hero; occUniforms(s.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${WIND} varying vec3 vWP;`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvec3 io=vec3(0.); \n#ifdef USE_INSTANCING\nio=instanceMatrix[3].xyz;\n#endif\ntransformed=sway(transformed,io,${k.toFixed(2)}*smoothstep(.02,2.8,position.y)*.22+${k.toFixed(2)}*.085*smoothstep(.04,.75,position.y)*sin(position.x*3.+position.y*2.));`).replace('#include <project_vertex>', `#include <project_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvWP=(modelMatrix*wq).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform vec3 uSun,uSunC,uHero; ' + OCC_HEAD).replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${m.alphaTest ? '' : 'gl_FragColor.a=1.;'} occApply(gl_FragColor, ${fade ? 'mix(.3,1.,smoothstep(1.,2.8,length((vWP-uHero).xz)))' : 'occFade(vWP,.14)'});`)
      .replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;')).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n vec3 Vd=normalize(cameraPosition-vWP); float tr=pow(max(0.,dot(-Vd,uSun)*.5+.5),4.); float rim=pow(1.-min(1.,abs(dot(normal,normalize(vViewPosition)))),2.); totalEmissiveRadiance += diffuseColor.rgb*(uSunC*(.054+tr*.43+rim*.13)+vec3(.10,.125,.15));'); }; m.customProgramCacheKey = () => 'leaf' + k + (fade ? 'f' : '') + (m.alphaTest ? 't' : ''); return m;
}
const cardGeo = (cards) => { const pos = [], nor = [], uv = [], col = [], idx = []; let n = 0; const M = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(); for (const c of cards) { q.setFromEuler(new T.Euler(c.rx, c.ry, c.rz)); M.compose(new T.Vector3(c.x, c.y, c.z), q, new T.Vector3(c.s, c.s * (c.a || 1), c.s)); for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) { v.set(a, b, 0).applyMatrix4(M); pos.push(v.x, v.y, v.z); const nx = v.x - c.cx, ny = (v.y - c.cy) + 0.5, nz = v.z - c.cz, l = Math.hypot(nx, ny, nz) || 1; nor.push(nx / l, ny / l, nz / l); uv.push(a + 0.5, b + 0.5); const L = c.l ?? 1; const tip = smooth(-.2,1.2,ny);
      col.push(L*(.75+.37*tip),L*(.85+.22*tip),L*(1.11-.19*tip)); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g; };
const white = (g) => { const n = g.attributes.position.count; g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3)); return g; };

function canopyTree(seed, { blobs = 7, h = 5, spread = 2, cards = 26, size = 1.9, trunk = 0.26 }) { // returns [trunkGeo, leafGeo]
  const R = new Rand(seed), tr = [], cs = []; const lean = R.r(-0.5, 0.5); const top = [lean, h * 0.62, R.r(-0.3, 0.3)]; tr.push(tube([[0, -0.4, 0], [lean * 0.15, h * 0.2, 0.05], [lean * 0.7, h * 0.42, 0], top], trunk, 8, 10, (t) => 1.5 - t * 0.85)); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + R.n(); tr.push(tube([[Math.cos(a) * 0.17, .52, Math.sin(a) * .17], [Math.cos(a+.21) * 0.52, .13, Math.sin(a+.21) * 0.52], [Math.cos(a) * 1.13, -0.24, Math.sin(a) * 1.13]], trunk * .58, 3, 5, (t) => 1.1 - t * 0.7)); }
  for (let b = 0; b < blobs; b++) { const a = b * 2.4 + R.r(-0.4, 0.4), d = b === 0 ? 0 : spread * R.r(0.6, 1), y = h * (b === 0 ? 0.95 : R.r(0.53, 0.91)), cx = top[0] + Math.cos(a) * d, cz = top[2] + Math.sin(a) * d, r = size * R.r(0.75, 1.05); if (b) {
      // Branches fork into thinner spurs where the crown spreads.
      const heel = [top[0]*.78,h*(.43+.052*Math.sin(a)),top[2]*.7];
      const node = [(cx+top[0])*.5-Math.sin(a)*.22,(y+h*.45)*.5+.2,(cz+top[2])*.5+Math.cos(a)*.22];
      tr.push(tube([heel,node,[cx,y,cz]],trunk*.42,4,5,t=>1.33-1.08*t));
      tr.push(tube([node,[cx-.59*Math.sin(a),y+.39,cz+.59*Math.cos(a)]],trunk*.21,2,4,t=>1.1-.98*t));
    } for (let i = 0; i < cards; i++) { const u = R.r(-1, 1), th = R.r(0, 6.283), q = Math.sqrt(1 - u * u), rr = r * Math.cbrt(R.r(0.35, 1)) * 0.82, yy = Math.max(-0.45, u); cs.push({ x: cx + Math.cos(th) * q * rr, y: y + yy * rr * 0.55, z: cz + Math.sin(th) * q * rr, cx, cy: y - r * 0.35, cz, s: r * R.r(0.75, 1.15), rx: R.r(-1.1, 1.1), ry: R.r(0, 6.283), rz: R.r(0, 6.283), l: 0.46 + 0.73 * smooth(-0.6, 0.8, yy * 0.8 + (y - h * 0.75) * 0.5) }); } }
  return [U.mergeGeometries(tr.map(woodGeometry)), cardGeo(cs)];
}
function pineTree(seed) { // "welcoming pine": leaning trunk carrying flat clouds of needles
  const R = new Rand(seed), cs = [], tr = [], h = 5.6, tip = [0.9, h, 0.2], tk = [[0, -0.4, 0], [-0.35, h * 0.28, 0.1], [0.45, h * 0.6, -0.1], tip]; tr.push(tube(tk, 0.24, 16, 7, (t) => 1.5 - t * 1.1)); for (let i = 0; i < 4; i++) { const a = i * 1.6; tr.push(tube([[Math.cos(a) * 0.1, 0.2, Math.sin(a) * 0.1], [Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45], [Math.cos(a) * 0.9, -0.25, Math.sin(a) * 0.9]], 0.12, 4, 5, (t) => 1.1 - t * 0.7)); }
  const pads = [[0.9, h + 0.1, 0.2, 1.25], [-0.5, h * 0.86, 0.9, 1.0], [2.0, h * 0.8, -0.5, 1.2], [-1.7, h * 0.64, -0.2, 1.3], [1.5, h * 0.62, 1.2, 1.1], [0.2, h * 0.7, -1.6, 1.15], [-1.0, h * 0.46, 1.1, 0.95]]; for (const [x, y, z, r] of pads) { const k = Math.min(0.9, (y / h) * 0.85), bx = k < 0.6 ? 0.1 : 0.5; tr.push(tube([[bx, y - 0.75, 0], [(x + bx) / 2, y - 0.25, z / 2], [x, y - 0.08, z]], 0.1, 6, 5, (t) => 1.2 - t * 0.8)); for (let i = 0; i < 15; i++) { const a = i * 2.4, d = r * Math.sqrt(i / 15) * 0.95; cs.push({ x: x + Math.cos(a) * d, y: y + (1 - d / r) * 0.34 + R.r(-0.05, 0.08), z: z + Math.sin(a) * d, cx: x, cy: y - 1.6, cz: z, s: r * R.r(0.95, 1.25), rx: -Math.PI / 2 + R.r(-0.45, 0.45), ry: R.r(-0.45, 0.45), rz: R.r(0, 6.28), l: 0.72 + 0.34 * (1 - d / r) }); } } return [U.mergeGeometries(tr.map(woodGeometry)), cardGeo(cs)]; }
function bambooClump(seed) {
  const R = new Rand(seed), stems = [], cs = [];
  for(let i=0;i<6;i++){
    const a = i*2.4, d = R.r(.25,1.05), h = R.r(3.6,7.1);
    const x=Math.cos(a)*d, z=Math.sin(a)*d;
    const bend = R.r(.19,1.15);
    const point = t => [x+Math.cos(a)*bend*t*t,h*t,z+Math.sin(a)*bend*t*t];
    stems.push(tube([[x,-3,z],point(.1),point(.56),point(1)],.069,10,6,t=>1.32-t*.84).toNonIndexed());
    for(let j=0;j<8;j++){
      const u = .24+.106*j+R.r(-.03,.03), base=point(u);
      const angle = a+j*2.4, L= R.r(.4,.87), dx=L*Math.cos(angle), dz=L*Math.sin(angle);
      const x=base[0]+dx, y=base[1]+.34, z=base[2]+dz;
      stems.push(tube([base,[x-dx*.52,y-.07,z-dz*.52],[x,y,z]],.023,2,3,t=>1.3-t).toNonIndexed());
      for(const k of [0,1]) cs.push({x,y,z,cx:base[0],cy:y-.65,cz:base[2],
        s:R.r(1.25,2.07),a:.84,rx:k?-.88:.18,ry:R.r(0,6.28),rz:R.r(-.4,.4),l:.6+.58*u});
    }
  }
  return [white(U.mergeGeometries(stems)),cardGeo(cs)];
}

class Foliage {
  constructor() { this.group = new T.Group(); this.group.name = 'foliage'; this.trees = new T.Group(); this.grass = new T.Group(); this.group.add(this.trees, this.grass); this.texs = { leaf: leafTexture('leaf'), sakura: leafTexture('sakura'), pine: leafTexture('pine'), bamboo: sprayTexture('cane'), reed: sprayTexture('reed'), grass: sprayTexture('grass') };
    this.mats = { leaf: leafMat(this.texs.leaf, { color: 0x87ba91 }), sakura: leafMat(this.texs.sakura, { color: 0xffceda }), pine: leafMat(this.texs.pine, { color: 0x6aa69b }), bamboo: leafMat(this.texs.bamboo, { color: 0x94c1a4, alphaTest:.27 }), bush: leafMat(this.texs.reed, { color: 0xa1c496, fade: true, userK:.62, alphaTest:.34 }) }; this.bark = barkMaterial(); const bm = new T.MeshStandardMaterial({ color: 0x538063, roughness: 0.6 }); bm.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat nd=abs(fract((vWP.y+vWP.x*.06)*1.28)-.5); diffuseColor.rgb*=(1.-.52*(1.-smoothstep(.0,.058,nd))+.35*(1.-smoothstep(.017,.03,abs(nd-.062))))*mix(vec3(.42,.7,.84),vec3(.95,1.,.72),smoothstep(-.6,6.5,vWP.y));'); }; this.bambooM = __cglOcclude(bm, 'bamboo'); }
  update(camera) { this.meadow?.(camera.position); }
  /** scatter: instances grouped in spatial chunks so frustum culling stays effective */
  put(target, parts, list, { chunk = 26, cast = true } = {}) { const cells = new Map(); for (const i of list) { const k = Math.floor(i.x / chunk) + ',' + Math.floor(i.z / chunk); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); } const M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), c = new T.Color(); for (const L of cells.values()) for (const [geo, mat, sh] of parts) { const m = new T.InstancedMesh(geo, mat, L.length); L.forEach((i, n) => { M.compose(new T.Vector3(i.x, i.y, i.z), q.setFromEuler(e.set(i.rx || 0, i.ry || 0, i.rz || 0)), new T.Vector3(i.s, i.s * (i.sy || 1), i.s)); m.setMatrixAt(n, M); if (i.c) m.setColorAt(n, c.set(i.c)); }); m.castShadow = cast && sh !== false; m.receiveShadow = true; m.computeBoundingSphere(); m.matrixAutoUpdate = false; target.add(m); } }
  /** a tree of height h at (x,z) must not hide the walkable ground behind it (camera looks towards -z) */
  clear(x, z, h) { for (let k = 0.5; k < h * 0.62; k += 0.8) if (walkSdf(x, z - k) < 0 && Math.abs(x) < HALF && Math.abs(z - k) < HALF) return false; return true; }
  build(atlas) {
    const R = new Rand(99), T1 = { leaf: [], leaf2: [], sakura: [], sakura2: [], pine: [], bamboo: [] }; const taken = SPOTS.map((q) => [q[0], q[1], q[3] + 0.4]); const free = (x, z, r) => { for (const t of taken) if ((t[0] - x) ** 2 + (t[1] - z) ** 2 < (r + t[2]) ** 2) return false; taken.push([x, z, r]); return true; };
    for (let i = 0; i < 9000; i++) { const x = R.r(-104, 104), z = R.r(-104, 92), m = Math.max(Math.abs(x), Math.abs(z)), out = m > HALF - 3, d = out ? Math.max(walkSdf(x, z), m - HALF + 3.5) : walkSdf(x, z); if (d < 0.9 || riverDist(x, z) < RIVER_HW + 1.8) continue; const n = fbm(x * 0.05 + 11, z * 0.05 + 3, 3), n2 = fbm(x * 0.04 + 70, z * 0.04, 3), y = groundY(x, z); if (y > 24) continue; const blue = x - z < 0; let kind = n2 > 0.605 ? 'bamboo' : n > (blue ? .49 : .51) ? 'sakura' : n < 0.42 || y > 9 ? 'pine' : 'leaf'; if (kind === 'leaf' && R.n() < 0.5) kind = 'leaf2'; if (kind === 'sakura' && R.n() < 0.5) kind = 'sakura2'; let s = R.r(0.68, 1.12); const H = { leaf: 6.4, leaf2: 5.4, sakura: 5.8, sakura2: 5, pine: 6.4, bamboo: 7 }[kind]; while (!out && s > 0.34 && !this.clear(x, z, H * s)) s -= 0.1; if (!out && s <= 0.36) continue; if (out && R.n() < 0.35 && m > HALF + 12) continue; if (!free(x, z, (kind === 'bamboo' ? 0.9 : 1.5) * s)) continue; T1[kind].push({ x, y: y - 0.15, z, s, ry: R.r(0, 6.28), sy: R.r(0.9, 1.1), c: kind.startsWith('sakura') ? R.pick([0xffffff, 0xffe9f2, 0xffd9e6]) : R.pick([0xe5f8f6, 0xd4ebda, 0xf8f4c1, 0xaadcd7]) }); }
    // Outside the arena there is no walk test. Keep tall foreground
    // crowns from projecting over either team's respawn circle.
    for (const key in T1) {
      T1[key] = T1[key].filter(({ x, z, s, y }) =>
        FOUNTAINS.every(f => Math.hypot(x-f.x, z-f.z-Math.sign(f.z)*(.70*y+5.1*s)) > 7.85));
    }
    this.boughs=[...T1.sakura,...T1.sakura2,...T1.leaf];
    const mk = (g, m) => [[g[0], this.bark], [g[1], m]]; this.put(this.trees, mk(canopyTree(3, { blobs: 8, h: 5.6, spread: 1.9 }), this.mats.leaf), T1.leaf); this.put(this.trees, mk(canopyTree(8, { blobs: 6, h: 4.8, spread: 1.6, size: 1.8 }), this.mats.leaf), T1.leaf2); this.put(this.trees, mk(canopyTree(21, { blobs: 8, h: 4.9, spread: 2.3, size: 1.7 }), this.mats.sakura), T1.sakura); this.put(this.trees, mk(canopyTree(34, { blobs: 6, h: 4.2, spread: 1.9, size: 1.6 }), this.mats.sakura), T1.sakura2); this.put(this.trees, mk(pineTree(5), this.mats.pine), T1.pine); this.put(this.trees, mk(canopyTree(55, { blobs: 10, h: 6.4, spread: 2.7, size: 1.9, cards: 30, trunk: 0.02 }), this.mats.sakura), SPOTS.filter((q) => q[2] === 'spirit').map(([x, z]) => ({ x, z, y: groundY(x, z) + 0.2, s: 1.05, c: 0xfff0f6 }))); const bb = bambooClump(9); this.put(this.trees, [[bb[0], this.bambooM], [bb[1], this.mats.bamboo]], T1.bamboo); this.treeCount = Object.values(T1).reduce((a, l) => a + l.length, 0);
    if (atlas) for (const list of Object.values(T1)) for (const tree of list) {
      atlas.stamp(tree.x, tree.z, tree.s*3.6, .42);
      atlas.stamp(tree.x, tree.z, tree.s*1.35, .72, 0, .13);
    }
    this.colliders = [];
for (const list of [T1.leaf, T1.leaf2, T1.sakura, T1.sakura2, T1.pine, T1.bamboo]) for (const tr of list) this.colliders.push({ x: tr.x, z: tr.z, r: 0.42 * (tr.s || 1) + 0.12, h: 4.4 * (tr.s || 1) });
this.buildBushes(R, atlas);
    this.buildGrass(R);
    this.buildPlants(R, atlas);
    borderGardens(this.put.bind(this),this.group,atlas,leafMat(null,{color:0xffffff,alphaTest:0,userK:.68}));
    riverLotus(this.put.bind(this), this.group, atlas);
  }
  buildBushes(R, atlas) { // tall reed bushes that hide units
    const g = sprayMesh(true);
    const L = []; for (const b of BUSHES) { const l = Math.hypot(b.x2 - b.x1, b.z2 - b.z1), m = Math.round((l + 2) * b.w * 2.15); for (let i = 0; i < m; i++) { const t = R.n(), a = R.r(0, 6.28), d = Math.sqrt(R.n()) * b.w, x = b.x1 + (b.x2 - b.x1) * t + Math.cos(a) * d, z = b.z1 + (b.z2 - b.z1) * t + Math.sin(a) * d; L.push({ x, z, y: Math.max(groundY(x, z), WATER_Y - 0.3) - 0.05, s: R.r(0.85, 1.15), ry: R.r(0, 6.28), c: R.pick([0xffffff, 0xe6f6e2, 0xd4ecdf]) }); } } this.put(this.group, [[g, this.mats.bush]], L, { chunk: 30 }); this.bladeBush = this.mats.bush;
    if(atlas) for(const b of L) atlas.stamp(b.x,b.z,b.s*1.22,.55);
  }
  buildGrass(R) {
    const g=sprayMesh(false);
    this.grassMat=leafMat(this.texs.grass,{color:0xa8c699,alphaTest:.29,userK:.94});
    const L = []; for (let i = 0; i < 62000; i++) { const x = R.r(-HALF - 6, HALF + 6), z = R.r(-HALF - 8, HALF + 4), d = walkSdf(x, z); if (laneDist(x, z) < -1.1 + fbm(x * 0.3, z * 0.3, 2) * 1.6 || riverDist(x, z) < RIVER_HW + 0.7 || baseDist(x, z) < 0.5 || pitDist(x, z) < 0.6) continue; const p = pathDist(x, z); if (p < -1 && R.n() < 0.75) continue; if (d > 0.2 && d < 1.6) continue; if (d > 1.6 && R.n() < 0.55) continue; const nn = fbm(x * 0.16, z * 0.16, 2); if (nn < 0.391) continue; L.push({ x, z, y: groundY(x, z) - 0.03, s: R.r(.75,1.32) * (.33 + nn * 1.25), ry: R.r(0, 6.28), c: R.pick([0xeaf8ed, 0xf4f0ce, 0xccf7ea, 0xd1efdf]) }); } this.grassN = L.length;
    this.meadow=meadow(this.grass,L);
     this.put(this.grass, [[g, this.grassMat]], L, { chunk: 13, cast: false }); }
  buildPlants(R, atlas) { // scanned ferns, shrubs, rocks, stumps from Poly Haven + glowing flowers
    const parts = (name, o = {}) => { const out = []; const s = A.glb[name].scene; s.updateMatrixWorld(true); s.traverse((m) => { if (!m.isMesh) return; const g = m.geometry.clone(); for (const k of Object.keys(g.attributes)) { const a = g.attributes[k]; if (!['position', 'normal', 'uv'].includes(k)) { g.deleteAttribute(k); continue; } const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let q = 0; q < a.itemSize; q++) f[i * a.itemSize + q] = a.getComponent(i, q); g.setAttribute(k, new T.BufferAttribute(f, a.itemSize)); } g.applyMatrix4(m.matrixWorld); g.computeBoundingBox(); const b = g.boundingBox; g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); const sz = Math.max(b.max.x - b.min.x, b.max.z - b.min.z, (b.max.y - b.min.y)); g.scale(1 / sz, 1 / sz, 1 / sz); const mt = m.material.clone(); if (o.leaf) { mt.alphaTest = 0.4; mt.transparent = false; mt.side = T.DoubleSide; mt.depthWrite = true; mt.color.setHex(0xdcefd6); } if (mt.map) mt.map.anisotropy = A.aniso; if (o.rgb) { mt.color.setRGB(...o.rgb); mt.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat gl=dot(diffuseColor.rgb,vec3(.3,.55,.15)); diffuseColor.rgb=mix(vec3(gl)*vec3(.97,1.,1.02),diffuseColor.rgb,.3);'); }; mt.customProgramCacheKey = () => 'rock'; } out.push([g, mt]); }); return out; };
    const rocks = [...parts('rock_moss_set_01', { rgb: [1.5, 1.62, 1.75] }), ...parts('rock_moss_set_02', { rgb: [1.5, 1.62, 1.75] })], big = parts('namaqualand_boulder_02', { rgb: [0.95, 1.2, 1.5] }), fern = parts('fern_02', { leaf: true }), shrub = parts('shrub_02', { leaf: true }), stump = parts('tree_stump_01'); const L = rocks.map(() => []), LB = [], LF = fern.map(() => []), LS = shrub.map(() => []), LT = [];
    for (let i = 0; i < 9000; i++) { const x = R.r(-HALF - 8, HALF + 8), z = R.r(-HALF - 10, HALF + 5), d = walkSdf(x, z), rd = riverDist(x, z); const y = groundY(x, z) - 0.06; if (SPOTS.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[3] + 0.3)) continue; if (d > 0.15 && d < 1.5) { if (R.n() < 0.26 * smooth(0.36, 0.56, fbm(x * 0.14 + 30, z * 0.14, 2)) * 2) { const h = R.n() < 0.35 ? R.r(1.9, 3) : R.r(0.7, 1.5); L[(R.n() * rocks.length) | 0].push({ x, y: y - h * 0.28, z, s: h, ry: R.r(0, 6.28), rx: R.r(-0.2, 0.2) }); } else if (R.n() < 0.3) LF[(R.n() * fern.length) | 0].push({ x, y, z, s: R.r(1.1, 1.85), ry: R.r(0, 6.28) }); } else if (d > 1.5 && R.n() < 0.16) { R.n() < 0.6 ? LS[(R.n() * shrub.length) | 0].push({ x, y, z, s: R.r(1, 1.9), ry: R.r(0, 6.28) }) : LB.push({ x, y: y - 0.3, z, s: R.r(1.4, 3), ry: R.r(0, 6.28) }); } else if (d < -0.3 && laneDist(x, z) > 0.1 && R.n() < 0.05 && rd > RIVER_HW + 0.5) { LF[(R.n() * fern.length) | 0].push({ x, y, z, s: R.r(0.6, 1), ry: R.r(0, 6.28) }); } else if (rd < RIVER_HW + 0.6 && rd > RIVER_HW - 1.4 && laneDist(x, z) > 0.6 && pitDist(x, z) > 0.5 && R.n() < 0.3) L[(R.n() * rocks.length) | 0].push({ x, y: y - 0.08, z, s: R.r(0.3, 0.75), ry: R.r(0, 6.28) }); if (d > 1.2 && d < 5 && R.n() < 0.02 && LT.length < 40) LT.push({ x, y: y - 0.1, z, s: R.r(1, 1.7), ry: R.r(0, 6.28) }); }
    LF.forEach((list, i) => {
      LF[i] = list.filter(({ x, z }) => baseDist(x,z) > -.15 && pitDist(x,z) > -.15);
    });
    rocks.forEach((p, i) => { this.put(this.group, [p], L[i], { chunk: 48 }); for (const it of L[i]) this.colliders.push({ x: it.x, z: it.z, r: 0.5 * it.s + 0.2, h: it.s * 0.85 }); }); this.put(this.group, big, LB, { chunk: 48 }); for (const it of LB) this.colliders.push({ x: it.x, z: it.z, r: 0.55 * it.s + 0.25, h: it.s * 0.85 }); for (const it of LT) this.colliders.push({ x: it.x, z: it.z, r: 0.45, h: 0.9 }); fern.forEach((p, i) => this.put(this.group, [p], LF[i], { chunk: 48, cast: false })); shrub.forEach((p, i) => this.put(this.group, [p], LS[i], { chunk: 48, cast: false })); this.put(this.group, stump, LT, { chunk: 60 }); if (atlas) {
      for (const list of [...L, ...LS, ...LF, LB, LT]) {
        for(const item of list) atlas.stamp(item.x, item.z, item.s * .88, .62);
      }
    }
    const LL = [[], [], []]; for (let i = 0; i < 4700; i++) { const x = R.r(-HALF, HALF), z = R.r(-HALF, HALF), d = walkSdf(x, z); if (d > 2.4 || (d > 0.1 && d < 1.2) || laneDist(x, z) < 0.3 || riverDist(x, z) < RIVER_HW + 0.8 || baseDist(x, z) < 0.5 || pitDist(x, z) < 0.5 || fbm(x * 0.2 + 9, z * 0.2, 2) < 0.56) continue; LL[(fbm(x * 0.07, z * 0.07, 2) * 9 | 0) % 3].push({ x, y: groundY(x, z), z, s: R.r(0.7, 1.3), ry: R.r(0, 6.28) }); }
    const palette=[0x75adff,0xff6299,0xffae4a];
    this.flowerMats=palette.map(()=>leafMat(null,{
      color:0xffffff,alphaTest:0,userK:.56,roughness:.61,emissive:0x695a73,emissiveIntensity:.12
    }));
    LL.forEach((list,i)=>this.put(this.group,[[crocus(palette[i]),this.flowerMats[i]]],
      list,{chunk:40,cast:false}));
  }
}

return {leafMat,Foliage};
})();
const {festival} = (() => {
/** Silk lanterns and baked indirect light for the playable valley.
 * A single lookup per shaded pixel, independent of the number of lanterns.
 * Store the volume x,z,y for good locality looking down at the ground. */






const N=320,H=14;
const amber=[1,.275,.038],cyan=[.025,.52,1],ruby=[1,.079,.012],mint=[.02,.82,.56];
class Irradiance {
  constructor(){this.data=new Uint8Array(N*N*H*4)}
  lamp(x,y,z,r,col,power=1){
    const cx=N*.5+x*2-.5,cz=N*.5+z*2-.5,cy=y+1.5;
    const first=(c,h=2)=>Math.max(0,Math.floor(c-r*h));
    const last=(c,h=2)=>Math.min(h===2?N:H,Math.ceil(c+r*h));
    for(let k=first(cy,1);k<last(cy,1);k++){
      const dy=(k-cy)**2;
      for(let j=first(cz);j<last(cz);j++){
        const yz=dy+.25*(j-cz)**2;
        if(yz>=r*r)continue;
        for(let i=first(cx);i<last(cx);i++){
          const t=(yz+.25*(i-cx)**2)/(r*r);
          if(t>=1)continue;
          const f=235*power*(1-t)**2/(1+4.8*t);
          const l=((k*N+j)*N+i)*4;
          for(let c=0;c<3;c++)this.data[l+c]=Math.min(255,this.data[l+c]+col[c]*f+.5);
          this.data[l+3]=Math.min(255,this.data[l+3]+f*.35+.5);
        }
      }
    }
  }
  bake(){
    const t=new T.Data3DTexture(this.data,N,N,H);
    t.minFilter=t.magFilter=T.LinearFilter;
    t.needsUpdate=true;
    return t;
  }
}

function silks(data){
  const group=new T.Group();
  // Tassel, chased collars, silk ribs and the suspension cord share one lathe.
  const shape=[[0,-1.16],[.086,-1.15],[.046,-.81],[.096,-.76],[.045,-.67],[.048,-.57],
    [.195,-.57],[.195,-.486],[.146,-.473],[.28,-.419],[.38,-.34],[.459,-.217],[.49,0],
    [.459,.217],[.38,.34],[.28,.419],[.146,.473],[.195,.486],[.195,.57],[.027,.57],[.021,1.025],[0,1.025]];
  const anchor=new T.InstancedBufferAttribute(new Float32Array(data),4);
  const seed=new T.InstancedBufferAttribute(Float32Array.from({length:data.length/4},(_,i)=>i*2.14),1);
  for(const halo of [false,true]){
    const base=halo?new T.PlaneGeometry():lathe(shape,16);
    const g=new T.InstancedBufferGeometry();
    g.index=base.index;
    g.setAttribute('position',base.attributes.position);
    g.setAttribute('uv',base.attributes.uv);
    g.setAttribute('mount',anchor);g.setAttribute('seed',seed);
    g.instanceCount=anchor.count;
    const m=new T.ShaderMaterial({
      defines:halo?{HALO:1}:{},uniforms:{time:shared.time},
      transparent:halo,depthWrite:!halo,blending:halo?T.AdditiveBlending:T.NormalBlending,
      vertexShader:/* glsl */`
        uniform float time;
        attribute vec4 mount;
        attribute float seed;
        varying vec2 st;
        varying float colorKey,fire;
        void main(){
          colorKey=step(.58,fract(seed*.671));
          float a=time*1.43+mount.x*.27+mount.z*.14;
          fire=1.+.08*sin(a*2.1+seed)+.065*cos(time*6.4+seed);
          vec2 wind=vec2(.123*sin(a)+.046*cos(a*1.5+seed),.044*sin(a*1.8));
          vec3 p=mount.xyz;
          #ifdef HALO
            p.xz+=wind*mount.w;
            vec4 q=modelViewMatrix*vec4(p,1.);
            q.xy+=position.xy*mount.w*6.5;
            q.z+=.074;
            st=uv-.5;
            gl_Position=projectionMatrix*q;
          #else
            vec3 local=position;
            st=vec2(uv.x,position.y);
            local.xz+=wind*(1.-local.y);
            local.x+=.115*sin(a*2.+seed)*max(0.,-local.y-.65);
            gl_Position=projectionMatrix*modelViewMatrix*vec4(p+local*mount.w,1.);
          #endif
        }`,
      fragmentShader:/* glsl */`
        varying vec2 st;
        varying float colorKey,fire;
        void main(){
          #ifdef HALO
            float r=dot(st,st);
            gl_FragColor=vec4(mix(vec3(1.,.17,.019),vec3(1.,.45,.066),colorKey)*fire*(.16*exp(-24.*r)+.63*exp(-126.*r)),1.);
          #else
            float h=abs(st.y);
            float rib=smoothstep(.0,.26,abs(sin(st.x*50.2655)));
            float leaf=abs(fract(st.x*8.)-.5);
            float seal=abs(h+leaf*.52-.17);
            float edge=1.-smoothstep(.0,.029,seal);
            float core=max(0.,1.-h*2.05);
            vec3 hot=mix(vec3(3.8,.39,.045),vec3(3.9,1.62,.27),colorKey);
            vec3 c=mix(vec3(.62,.012,.005),hot,sqrt(core))*(.59+.41*rib)*fire;
            c=mix(c,vec3(1.5,.61,.071),edge*.86);
            if(h>.468)c=vec3(.50,.213,.037)*(.55+.35*rib+2.2*step(.93,sin(h*167.)));
            if(st.y<-.8)c=vec3(.83,.069,.018)*(.33+rib);
            if(st.y>.576)c=vec3(.107,.034,.012);
            gl_FragColor=vec4(c,1.);
          #endif
        }`
    });
    const mesh=new T.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=halo?5:0;
    group.add(mesh);
  }
  return group;
}

function festival(B,trees,markers){
  const lights=new Irradiance(),lamps=[],rng=new Rand(205);
  const hang=(x,y,z,size)=>{
    lamps.push(x,y-size,z,size);
    lights.lamp(x,y-size,z,2.8+size*2.4,amber,1.24*size);
  };
  const strand=(a,b,count,sag,scale=1)=>{
    const p=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-sag*4*t*(1-t),a[2]+(b[2]-a[2])*t];
    B.add('bronze',tube([0,.25,.5,.75,1].map(p),.025,12,4));
    for(let i=0;i<count;i++)hang(...p((i+.5)/count),scale*(i%2===0?.58:.41));
  };
  const stand=lathe([[0,-.4],[.32,-.4],[.28,.1],[.21,.2],[.15,.55],[.109,.6],[.073,3.7],[.14,3.74],[.077,3.82],[0,4]],10);
  const band=lathe([[.14,0],[.155,.05],[.16,.116],[.11,.154],[0,.154]],10);
  // Short paired standards keep the sightline across the lane clear.
  function post(x,z){
    const y=groundY(x,z);
    B.add('lacquer',stand,place(x,y,z));
    for(const h of [.55,3.32,3.68])B.add('gold',band,place(x,y+h,z));
    return [x,y+3.7,z];
  }
  for(const lane of LANE_KEYS){
    for(let s=31;s<LANE_LEN[lane].total-27;s+=16){
      for(const sign of [-1,1]){
        const edge=t=>{
          const p=lanePoint(lane,t),q=lanePoint(lane,t+.17);
          const f=sign*(LANE_HW[lane]+.61)/Math.max(.01,Math.hypot(p.x-q.x,p.z-q.z));
          return [p.x+(p.z-q.z)*f,p.z+(q.x-p.x)*f];
        };
        const a=edge(s-3.7),b=edge(s+3.7);
        if([a,b,edge(s)].some(([x,z])=>riverDist(x,z)<7.6||pathDist(x,z)<.35||walkSdf(x,z)<-.1))continue;
        strand(post(...a),post(...b),5,.61);
      }
    }
  }
  for(const [i,b] of BASES.entries()){
    const f=FOUNTAINS[i],tint=i?ruby:cyan;
    lights.lamp(f.x,groundY(f.x,f.z)+.5,f.z,8,tint,.56);
    for(let k=0;k<8;k++){
      const t=k*Math.PI/4+.39,x=f.x+6.6*Math.cos(t),z=f.z+6.6*Math.sin(t);
      lights.lamp(x,groundY(x,z)+1,z,4,tint,.96);
    }
    // The inner court is open on all three exits.
    const at=a=>[b.x+18.24*Math.cos(a),b.z+18.24*Math.sin(a)];
    for(let k=0;k<18;k++){
      const a=k*Math.PI/9,p=at(a),q=at(a+.274);
      if([p,q,at(a+.14)].some(([x,z])=>walkSdf(x,z)<.25||Math.max(Math.abs(x),Math.abs(z))>70||Math.hypot(x-f.x,z-f.z)<9))continue;
      strand(post(...p),post(...q),3,.44,1.18);
    }
  }
  for(const [x,z,type] of SPOTS){
    const y=groundY(x,z);
    if(type==='pavilion'){
      for(let i=0;i<6;i++){
        const at=t=>[x+2.37*Math.cos(t),y+3.97,z+2.37*Math.sin(t)];
        strand(at(i*Math.PI/3),at((i+1)*Math.PI/3),2,.28,.9);
      }
      lights.lamp(x,y+2,z,7,amber,1.05);
    }else if(type==='spirit'||type==='shrine'||type==='stupa'){
      lights.lamp(x,y+1.5,z,6.4,type==='spirit'?[1,.075,.28]:amber,1.12);
    }else{
      lights.lamp(x,y+.84,z,5.4,mint,.72);
    }
  }
  for(const {x,y,z,s,sy} of trees){
    if(s<.57||Math.abs(x)>78||Math.abs(z)>78||rng.n()>.68)continue;
    const a=rng.r(0,6.28);
    for(let j=0;j<3;j++){
      const t=a+j*1.68;
      hang(x+Math.cos(t)*1.26*s,y+(3.61-j*.32)*s*sy,z+Math.sin(t)*1.26*s,rng.r(.4,.68)*s);
    }
  }
  for(const {x,z,team,tier} of TOWERS){
    const b=tier===4;
    lights.lamp(x,groundY(x,z)+(b?3.4:1.64),z,b?11:6,team?ruby:cyan,b?1.12:.78);
  }
  for(const {x,z,type} of CAMPS)lights.lamp(x,groundY(x,z)+.7,z,6.8,type==='azure'?cyan:type==='ember'?amber:mint,.39);
  for(const [x,z] of markers)lights.lamp(x,groundY(x,z)+1.46,z,5.6,amber,1.08);
  return {volume:lights.bake(),group:silks(lamps)};
}

return {festival};
})();
const {lanterns,valleyLights} = (() => {
/** The river carries small lotus candles while paper lanterns drift outside the
 * playable valley. One instanced hull and one halo sheet for all of them. */




const TAU=Math.PI*2;
const hullVS = /* glsl */`
attribute vec4 light;
attribute float phase;
varying vec2 v;
varying float seed;
uniform float time;
vec3 drift(float q, float size){
 float a=time*(.36+.06*cos(q*3.))+q;
 return vec3(cos(a)*.11,sin(a*.9)*.036,sin(a)*.1)*min(1.,size*4.);
}
void main(){
  v=uv;seed=phase;
  vec3 center=light.xyz+drift(phase,light.w);
  if(light.w>1.)center.y+=4.*sin(time*.18+phase);
  vec3 local=position;
  #ifdef AURA
    vec4 p=modelViewMatrix*vec4(center+vec3(0.,light.w*.1,0.),1.);
    p.xy+=local.xy*light.w*5.6;
    gl_Position=projectionMatrix*p;
  #else
    gl_Position=projectionMatrix*modelViewMatrix*vec4(center+local*light.w,1.);
  #endif
}`;
const hullFS = /* glsl */`
varying vec2 v;
varying float seed;
uniform float time;
void main(){
  float j=sin(time*3.+seed)*.09+cos(seed*12.+time*6.)*.04;
  #ifdef AURA
    vec2 d=abs(v-.5);
    float r=dot(d,d);
    float fall=exp(-r*32.)*.21+exp(-r*166.)*.6;
    gl_FragColor=vec4(vec3(1.,.29,.052)*fall*.64*(1.+j),1.);
  #else
    float ribs=abs(sin(v.x*25.1327));
    float r=smoothstep(.03,.16,ribs);
    float flame=pow(1.-min(1.,abs(v.y-.36)*1.5),1.65);
    vec3 c=mix(vec3(.7,.046,.012), vec3(3.95,1.42,.235),clamp(flame+j,0.,1.))*(.74+.26*r);
    c*=.26+.74*smoothstep(.05,.1,v.y)*(1.-smoothstep(.92,.96,v.y));
    gl_FragColor=vec4(c,1.);
  #endif
}`;

function lanterns(data) {
  const group = new T.Group();
  const shape=[[0,-.52],[.3,-.52],[.31,-.43],[.36,-.32],[.45,.25],[.43,.39],[.38,.5],[.31,.53],[0,.54]];
  for(const halo of [false,true]){
    const geom=halo ? new T.PlaneGeometry(1,1) : new T.LatheGeometry(shape.map(([a,b])=>new T.Vector2(a,b)),16);
    const g=new T.InstancedBufferGeometry();
    g.index=geom.index;g.setAttribute('position',geom.attributes.position); g.setAttribute('uv',geom.attributes.uv);
    g.setAttribute('light',new T.InstancedBufferAttribute(new Float32Array(data),4));
    g.setAttribute('phase',new T.InstancedBufferAttribute(Float32Array.from({length:data.length/4},(_,i)=>i*2.318),1));
    g.instanceCount=data.length/4;
    const material=new T.ShaderMaterial({
      defines:halo?{AURA:1}:{}, uniforms:{time:shared.time}, vertexShader:hullVS,fragmentShader:hullFS,
      transparent:halo, blending:halo?T.AdditiveBlending:T.NormalBlending,depthWrite:!halo
    });
    const mesh=new T.Mesh(g,material);
    mesh.frustumCulled=false;mesh.renderOrder=halo?5:0;group.add(mesh);
  }
  return group;
}

function valleyLights(){
  const rng=new Rand(2429), lamps=[];
  for(let i=0;i<245;i++){
    const a=i*2.391,d=rng.r(102,155);
    lamps.push(Math.cos(a)*d,rng.r(7,43),Math.sin(a)*d,rng.r(1.04,2.18));
  }
  for(let t=-86;t<86;t+=rng.r(5.6,9)){
    for(let i=0;i<3;i++){
      const s=riverOffset(t)+(i===0?1:-1)*rng.r(3.6,5.7);
      const x=(t+s)*.7071,z=(t-s)*.7071;
      if(groundY(x,z)>WATER_Y-.14||pitDist(x,z)<1||Math.abs(t)<10) continue;
      const size=rng.r(.26,.42);
      lamps.push(x,WATER_Y+size*.43,z,size);
    }
  }
  const group=lanterns(lamps);
  // Drift along the rim of each fountain. The pair of trails never cross
  // the central spawn point where silhouettes and health bars must stay clear.
  const pos=[],seed=[],colors=[];
  FOUNTAINS.forEach(({x,z},team)=>{
    for(let i=0;i<230;i++){
      const s=rng.n(),a=i*2.4;
      pos.push(x,groundY(x,z)+.12,z);
      seed.push(a,s,rng.n());
      colors.push(...(i%5===0?[1,.53,.1]:team?[1,.18,.05]:[.09,.7,1]));
    }
  });
  const g=new T.BufferGeometry();
  for(const [k,v] of [['position',pos],['seed',seed],['tint',colors]])g.setAttribute(k,new T.Float32BufferAttribute(v,3));
  const m=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,uniforms:{time:shared.time,uCglS:shared.cglS},
    vertexShader:`
      uniform float time,uCglS;attribute vec3 seed,tint;varying vec3 hue;
      void main(){
        float h=fract(seed.z+time*(.08+.14*seed.y));
        float angle=seed.x+.32*time+h*.48;
        vec3 p=position+vec3(cos(angle),0.,sin(angle))*(5.05+1.62*seed.y-h*.33);
        p.y+=h*h*4.;
        hue=tint*pow(sin(h*3.14159),1.3)*(.8+1.1*seed.y);
        vec4 q=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*q;
        gl_PointSize=clamp((80.+230.*seed.z)*uCglS/max(uCglS,-q.z),1.,38.);
      }`,
    fragmentShader:`
      varying vec3 hue;
      void main(){
        vec2 p=abs(gl_PointCoord-.5);
        float d=dot(p,p);
        float s=exp(-d*66.)+exp(-d*19.)*.21+exp(-min(p.x,p.y)*42.-length(p)*6.);
        gl_FragColor=vec4(hue*s,1.);
      }`
  });
  const stars=new T.Points(g,m);stars.frustumCulled=false;stars.renderOrder=6;group.add(stars);
  return group;
}

return {lanterns,valleyLights};
})();
const {firmament,horizon} = (() => {
/** Sky and horizon are shaded at scene resolution before bloom. The sky
 * is a projection of a hemisphere, independent of the camera's position.
 * Cliffs and cloud banks, in contrast, have parallax during flight. */




const common=/* glsl */`
  uniform float time, daylight;
  uniform vec3 skyTint;
  uniform sampler2D mist;
  const vec3 moonAxis=vec3(.587,.328,.767);
  float field(vec2 p){
    return dot(textureLod(mist,p,0.).rgb,vec3(.56,.29,.15));
  }
  vec3 horizonColor(){
    return daylight<.5 ? mix(skyTint,vec3(.231,.124,.41),.58)*.24 :
      mix(skyTint*1.16,vec3(1.46,.59,.29),daylight-1.);
  }
`;
const skyFS=common+/* glsl */`
  varying vec3 ray;
  vec3 hash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.xxy+q.yxx)*q.zyx);
  }
  vec3 stars(vec2 grid,float threshold,float size){
    vec3 rnd=hash(floor(grid));
    vec2 d=fract(grid)-(.14+.72*rnd.xy);
    vec2 uv=d/size;
    float intensity=exp(-dot(uv,uv)*4.);
    float spike=exp(-7.*length(uv))+.22*exp(-length(uv)*.93-min(abs(uv.x),abs(uv.y))*19.);
    float lum=step(threshold,rnd.z)*(.86+.31*sin(time*(.66+rnd.y*2.)+rnd.z*582.));
    return mix(vec3(.73,1.,1.41),vec3(1.51,1.,.65),rnd.x*rnd.x)*(intensity+spike)*lum;
  }
  // Three scales of impact basins cut into the lunar maria.
  float basin(vec2 p){
    vec3 seed=hash(floor(p));
    vec2 uv=fract(p)-(.31+.38*seed.xy);
    float d=length(uv)/(.079+.208*seed.z);
    float lip=exp(-37.*(d-1.)*(d-1.));
    return seed.z*(.21*lip+.16*uv.y*lip-.165*(1.-smoothstep(.68,1.,d)));
  }
  vec3 moon(vec2 uv){
    vec3 n=vec3(uv,sqrt(max(0.,1.-dot(uv,uv))));
    vec2 plane=uv/(1.+n.z);
    float patches=field(plane*.45+vec2(.55,.23));
    float relief=field(plane*1.46);
    float sea=smoothstep(.438,.58,patches*.77+relief*.23);
    float detail=basin(plane*6.94)+.89*basin(plane*17.)+.56*basin(plane*39.);
    float lum=(.27+.51*sea+detail+.48*relief)*(1.+.23*n.y+.17*n.x);
    return mix(vec3(.56,.94,1.25),vec3(1.21,1.12,.91),sea)*lum+vec3(.94,.91,.62)*pow(1.-n.z,3.);
  }
  // Two inclined ecliptics, a calendar of 28 lunar mansions and a
  // slowly moving pearl. Radii are expressed in apparent lunar radii.
  float wire(float d,float px){
    float w=max(.007,px);
    return (1.-smoothstep(.0,w,abs(d)))*min(1.,.013/w);
  }
  vec3 astrolabe(vec2 p,float px){
    float r=length(p),theta=atan(p.y,p.x);
    float t=theta+.021*time;
    float lunar=abs(fract(t*4.456338+.5)-.5);
    float jade=abs(fract(t*1.1140845+.5)-.5);
    float notch=abs(fract(t*17.82535+.5)-.5);
    float major=1.-smoothstep(.012,.034,jade);
    float bells=length(vec2(lunar*.303,r-1.342));
    float filigree=wire(r-1.155,px)*.65+wire(r-1.296,px)*.38;
    filigree+=wire(r-1.182,px)*smoothstep(.42,.81,sin(7.*t));
    filigree+=wire(.074*notch,px)*.21*(1.-smoothstep(.021,.033,abs(r-1.238)));
    filigree+=wire(.3*lunar,px)*.48*(1.-smoothstep(.051,.068,abs(r-1.237)));
    filigree+=wire(bells-.018,px)*(.62+major);
    float diamond=abs(jade)*1.34+abs(r-1.415)*.48;
    filigree+=wire(diamond-.047,px*.64)+.54*exp(-diamond*68.);
    vec2 a=mat2(.944,-.33,.33,.944)*p;
    vec2 b=mat2(.961,.277,-.277,.961)*p;
    float arc=length(a*vec2(.346,1.17));
    float trail=length(b*vec2(.445,1.45));
    float track=wire(arc-1.,px)*.84+wire(arc-1.032,px)*.27+wire(trail-1.,px)*.47;
    float turn=time*.119;
    vec2 pearl=a-vec2(cos(turn)/.346,sin(turn)/1.17);
    float dotLight=exp(-length(pearl)*24.)*2.+.41*exp(-length(pearl)*6.);
    float halo=exp(-abs(1.15-r)*10.)*.14+.11*exp(-abs(arc-1.)*66.);
    return vec3(1.72,.79,.246)*(filigree+track+halo+dotLight)+
        vec3(.37,.59,.76)*(major*exp(-bells*14.)+dotLight);
  }
  vec3 curtain(float theta,float altitude,float k){
    // Integer frequencies and wrapped texture coordinates keep the
    // northern seam invisible even when orbiting the full sky.
    float phase=time*.128+k*3.7;
    float a=theta-.69;
    float fold=sin(4.*a+1.42+phase*.29+.5*sin(a*6.-phase));
    float detail=sin(a*11.+phase+.72*cos(a*8.+phase*.49));
    float edge=.359+.223*k+.124*fold+.025*detail+.012*sin(a*23.-phase);
    float y=altitude-edge;
    if(y<-.165||y>.63)return vec3(0.);
    float wave=.5+.5*sin(a*5.+phase*.32+1.03);
    vec2 uv=vec2(theta*.95492966+.008*time+.07*fold+.014*detail-.19*y,.21*y+phase*.04);
    vec3 fibers=textureLod(mist,uv,0.).rgb;
    float brush=textureLod(mist,uv*vec2(6.,.78),0.).g;
    float slats=smoothstep(.31,.67,dot(fibers,vec3(.24,.38,.38))+.34*brush-.17);
    float fringe=exp(-abs(y-.006)*106.);
    float diffuse=exp(-abs(y)*21.);
    float body=exp(-max(0.,y)*(9.42-3.4*fibers.r))*smoothstep(-.009,.022,y);
    float energy=body*(.047+.65*slats+.22*brush)+.34*fringe+.159*diffuse;
    vec3 cyan=mix(vec3(.013,.85,.79),vec3(.055,.32,.89),wave);
    vec3 rose=mix(vec3(.84,.072,.43),vec3(.29,.037,.73),wave);
    vec3 col=mix(cyan,rose,clamp(smoothstep(.015,.168,y)+.71*k,0.,1.));
    float pulse=.52+.48*sin(a*6.-phase*.44+.31);
    return col*energy*(.45+.71*pulse)*(1.-.22*k);
  }
  vec3 meteor(vec3 r,float k){
    float clock=time*.194+k;
    float t=fract(clock);
    vec3 h=hash(vec2(floor(clock),k));
    if(t>.52)return vec3(0.);
    float angle=k<.5?.79+.64*(h.x-.5):6.283*h.x;
    vec3 dir=vec3(cos(angle),0.,sin(angle));
    vec3 side=vec3(-dir.z,0.,dir.x);
    float dt=t*2.85;
    vec3 point=normalize(dir+vec3(0.,.594+.37*h.y-.416*dt,0.)+side*(dt-.51)*.79);
    vec3 move=normalize(side*.79-vec3(0.,.416,0.));
    vec3 diff=r-point;
    float v=-dot(diff,move);
    float width=abs(dot(diff,normalize(cross(move,point))));
    float glow=exp(-length(diff)*211.);
    float trail=exp(-max(v,0.)*9.)*(exp(-width*892.)+.122*exp(-width*147.))*smoothstep(-.003,.003,v);
    vec3 color=mix(vec3(.69,1.45,1.96),vec3(2.,.98,.34),h.y);
    return color*(trail+glow*3.6)*smoothstep(.0,.065,t)*(1.-smoothstep(.343,.52,t))*
      smoothstep(.87,.96,dot(point,r));
  }
  void main(){
    vec3 r=normalize(ray);
    vec3 axis=normalize(moonAxis);
    float a=length(axis-r);
    float pixel=max(.00052,length(dFdy(r)));
    vec3 c=horizonColor();
    if(r.y<-.07){gl_FragColor=vec4(c,1.);return;}
    vec2 uv=r.xz/(1.+abs(r.y));
    vec2 at=r.xz/max(.153,r.y+.147);
    vec2 drift=vec2(time*.00149,0.);
    vec2 cloud=vec2(at.x*.156,at.y*.289)+drift;
    vec3 weather=textureLod(mist,cloud*.54,0.).rgb;
    cloud+=weather.gr*.18;
    float vapor=field(cloud)*.54+field(cloud*3.8+drift)*.26+weather.r*.2;
    float shadow=field(cloud+vec2(.019,-.024));
    float rim=clamp(.41+3.75*(vapor-shadow),0.,1.);
    float fringe=smoothstep(.482,.657,vapor);
    float density=smoothstep(.462,.59,vapor)*(.91-.78*smoothstep(.08,.59,r.y));
    if(daylight>.5){
      float dusk=daylight-1.;
      float h=smoothstep(.041,.543,r.y);
      c=mix(c*.73,mix(vec3(.054,.224,.572),vec3(.074,.032,.194),dusk),sqrt(h));
      vec3 ice=mix(vec3(.79,.95,1.09),vec3(.97,.346,.23),dusk);
      vec3 gold=vec3(1.42,.75,.36);
      c+=gold*exp(-a*6.8)*.87;
      vec3 lit=ice*(.41+.37*fringe+.48*rim)+gold*exp(-a*3.8)*(1.54-fringe);
      lit+=mix(vec3(.64,.81,.92),gold,dusk)*rim*exp(-abs(vapor-.53)*23.)*.52;
      c=mix(c,lit,density);
      c+=vec3(4.7,3.16,1.87)*(1.-smoothstep(.039,.041,a))*(1.-density*.65);
    }else{
      float ang=atan(r.x,r.z);
      float alt=asin(clamp(r.y,-1.,1.));
      float starlight=smoothstep(.11,.334,r.y);
      c=mix(c,vec3(.009,.015,.075),smoothstep(.077,.315,r.y));
      c=mix(c,vec3(.003,.004,.033),smoothstep(.32,.85,r.y));
      vec3 warp=textureLod(mist,uv*.83,0.).rgb-.5;
      vec2 cloudUV=uv+.047*warp.gb;
      float lane=dot(r,normalize(vec3(.476,.45,-.74)))+.17*warp.r+.09*warp.g;
      float band=exp(-abs(lane)*7.2);
      float gas=field(cloudUV*1.6)*.42+field(cloudUV*4.4)*.26+field(cloudUV*11.27)*.2+field(cloudUV*23.)*.12;
      float rift=smoothstep(.005,.041,abs(lane+.176*(gas-.47)));
      vec3 nebula=mix(vec3(.037,.208,.64),vec3(.65,.092,.392),smoothstep(-.186,.188,warp.r+.4*warp.b));
      c+=nebula*band*(.046+1.1*smoothstep(.414,.655,gas))*(.53+.47*rift);
      c+=vec3(.77,.38,.26)*exp(-abs(lane)*16.)*smoothstep(.459,.706,gas);
      c+=(curtain(ang,alt,0.)+curtain(ang,alt,1.))*smoothstep(.06,.27,a);
      c+=starlight*(stars(uv*34.,.93,.145)*2.64+stars(uv*112.,.82,.134)*.92+
          stars(uv*287.,.49,.2)*band*.73);
      c+=meteor(r,.0)+meteor(r,.49)+meteor(r,1.34);
      c+=vec3(.038,.124,.29)*exp(-a*4.2)+vec3(.42,.87,1.25)*exp(-a*23.);
      if(a<.26){
        vec3 east=normalize(cross(axis,vec3(0.,1.,0.)));
        vec2 lunar=vec2(dot(east,r),dot(cross(east,axis),r))/.076;
        float radius=length(lunar);
        if(radius>1.)c+=astrolabe(lunar,pixel/.076);
        if(radius<1.02)c=mix(c,moon(lunar),1.-smoothstep(.989,1.009,radius));
      }
      vec3 wisp=mix(vec3(.037,.035,.111),vec3(.135,.057,.176),fringe);
      wisp+=exp(-a*5.8)*vec3(.17,.283,.503)+rim*vec3(.118,.091,.189);
      c=mix(c,wisp,density*.55*smoothstep(.084,.21,a));
    }
    gl_FragColor=vec4(mix(horizonColor(),c,smoothstep(-.07,.088,r.y)),1.);
  }
`;

function firmament(noise){
  const m=new T.ShaderMaterial({
    uniforms:{daylight:{value:0},skyTint:{value:new T.Color()},mist:{value:noise},time:shared.time},
    depthWrite:false,depthFunc:T.LessEqualDepth,
    vertexShader:/* glsl */`
      varying vec3 ray;
      void main(){
        ray=vec3(position.xy/vec2(projectionMatrix[0][0],projectionMatrix[1][1]),-1.)*mat3(viewMatrix);
        gl_Position=vec4(position.xy,1.,1.);
      }`,
    fragmentShader:skyFS
  });
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),m);
  mesh.frustumCulled=false;mesh.renderOrder=3;
  return mesh;
}

/** Successive square rings follow the terrain boundary, then descend to
 * the cloud sea and rise in three mountain ranges. Faces are emitted back
 * to front as seen from the valley. The distance falloff is evaluated here
 * instead of resolving a second, much denser fog in the post-process. */
function ranges(){
  const count=632,rows=94;
  const points=[],idx=[];
  for(let j=0;j<=rows;j++){
    const t=j/rows;
    const distance=EXT-.37+247*t**1.43;
    for(let i=0;i<count;i++){
      const a=2*Math.PI*i/count,dx=Math.sin(a),dz=Math.cos(a),m=Math.max(Math.abs(dx),Math.abs(dz));
      const scale=distance/m;
      const x=dx*scale,z=dz*scale;
      let y=0;
      if(distance<119){
        // A shallow overlap covers the terrain's last row of triangles.
        const e=groundY(dx*(EXT-.1)/m,dz*(EXT-.1)/m);
        y=(e+.12)*(1.-smooth(EXT,119,distance))-smooth(EXT,119,distance)*5;
      }else{
        const n=fbm(x*.018,z*.018,5),f=fbm(x*.062,z*.062,3);
        const k=distance+11*(f-.5)+19*(n-.5);
        const dome=(center,width)=>Math.max(0,1-((k-center)/width)**2);
        const folds=dome(151,29)*31+dome(219,39)*56+dome(306,48)*84;
        const body=smooth(.21,.75,n)*.94+.27;
        const crest=Math.abs(fbm(x*.028+62,z*.028,4)*2-1);
        const pillars=Math.pow(1.-crest,2.6)*.28;
        // Cut a lower pass below the moon. Extra ridges at medium
        // wavelength keep the fore-range distinct from the high peaks.
        const pass=1-.21*smooth(.985,.999,dx*.6077+dz*.7941);
        const rib=fbm(x*.094,z*.085,3)-.5;
        y=pass*folds*(body*.67+pillars+f*.23+rib*.17)+f*10-10;
        if(distance>331)y-=smooth(331,358,distance)*49;
      }
      points.push(x,y,z);
    }
  }
  for(let j=rows-1;j>=0;j--)for(let i=0;i<count;i++){
    const a=i+j*count,b=(i+1)%count+j*count;
    idx.push(a,a+count,b,b,a+count,b+count);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setIndex(idx);g.computeVertexNormals();
  return g;
}

const distantVS=/* glsl */`
  varying vec3 world, slope;
  void main(){
    world=position;
    slope=normal;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const distantFS=common+/* glsl */`
  varying vec3 world, slope;
  uniform vec3 sun;
  void main(){
    vec3 N=normalize(slope);if(N.y<0.)N=-N;
    vec2 uv=world.xz*.007;
    vec2 drift=vec2(.00196,.00045)*time;
    float dist=length(world-cglCamPos());
    float m=max(abs(world.x),abs(world.z));
    vec3 haze=horizonColor();
    vec2 ridgeUV=vec2(uv.x-uv.y+.23*uv.x,world.y*.004)*3.;
    vec3 face=texture2D(mist,ridgeUV).rgb;
    float veins=face.r*.47+face.g*.31+face.b*.22;
    vec2 steps=world.xz*.011;
    float ledge=field(steps+.35);
    float fracture=field(ridgeUV*vec2(2.97,2.33)+vec2(face.r*.09,0.));
    float snow=smoothstep(39.,65.,world.y+veins*23.-13.)*smoothstep(.25,.79,N.y+.57*fracture-.26);
    float sunlit=max(0.,dot(N,sun));
    float trees=smoothstep(.32,.82,N.y)*smoothstep(.28,.62,ledge);
    vec3 cliff=mix(vec3(.077,.117,.178),vec3(.056,.148,.124),trees);
    cliff=mix(cliff,vec3(.765,.851,.93),snow);
    cliff*=.16+veins*.82+fracture*.87;
    vec3 moonSide=normalize(vec3(moonAxis.x,.491,moonAxis.z));
    float silver=max(0.,dot(N,moonSide));
    if(daylight<.5){
      cliff*=vec3(.21,.344,.66)*(.22+.34*sunlit+silver*.57);
      cliff+=vec3(.014,.046,.106)*silver*veins;
      cliff+=vec3(.029,.092,.144)*snow*fracture;
    }else{
      float dusk=daylight-1.;
      cliff*=vec3(.48,.72,1.)*(.36+sunlit*.78);
      cliff+=mix(vec3(.18,.19,.188),vec3(.4,.137,.056),dusk)*silver*veins;
    }
    float layer=smoothstep(115.,345.,m);
    float distanceFog=smoothstep(36.,377.,dist);
    float k=.057+.286*distanceFog+.202*layer;
    vec3 col=mix(cliff,haze,k);
    // Two crossing fields form pale bands of mist trapped in the passes.
    vec2 q=uv*1.18+drift;
    float cloud=field(q)*.61+field(q*2.4+drift)*.28+field(q*6.7)*.11;
    float y=world.y-9.-.069*(m-135.)-(cloud-.5)*35.;
    float veil=(1.-smoothstep(-4.,12.,y))*.84;
    float stream=exp(-abs(y*.23-2.1+face.g)*1.3)*smoothstep(.41,.6,ledge);
    vec3 frost=mix(haze*.38,haze*1.36,smoothstep(.289,.683,cloud));
    // Silver ribbons of cloud curl between the different ridgelines.
    float silk=field(vec2(uv.x-uv.y,world.y*.05)+drift*2.6+veins*.061);
    float thread=exp(-abs(y*.119-1.34+silk-.35)*1.82)*smoothstep(.32,.63,silk);
    float upper=exp(-abs(y*.132-2.87+face.g)*2.6)*smoothstep(.34,.64,cloud);
    if(daylight<.5){
      frost+=vec3(.003,.119,.15)*cloud;
      col+=vec3(.041,.016,.067)*exp(-abs(y)*.055);
    }
    col=mix(col,frost,min(.97,veil+.48*stream+.74*thread+.29*upper));
    col=mix(col,haze,smoothstep(283.,349.,m)*.53);
    gl_FragColor=vec4(col,1.);
  }`;

// Wisp banks cross the edge of the sculpted terrain. Their varying height
// softens both the cutaway at the river mouth and the high northern ridge.
function cloudBank(){
  const grid=new T.PlaneGeometry(690,690,112,112);
  grid.rotateX(-Math.PI/2);
  const p=grid.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),r=Math.max(Math.abs(x),Math.abs(z));
    p.setY(i,8+.049*(r-100)+9*(fbm(x*.019,z*.019,3)-.42)+smooth(92,108,r)*(1-smooth(110,153,r))*Math.max(4,Math.min(21,groundY(x,z)+3)));
  }
  grid.computeBoundingSphere();
  return grid;
}

const bankFS=common+/* glsl */`
  varying vec3 world;
  void main(){
    float m=max(abs(world.x),abs(world.z));
    float gate=smoothstep(88.,105.,m+13.*(field(world.xz*.011)-.5))*(1.-smoothstep(149.,260.,m));
    // Leave the waterfall channel open for the water and spray.
    gate*=smoothstep(13.,24.,length(world.xz-vec2(86.)));
    if(gate<.01 || distance(cglCamPos(),world)<1.5)discard;
    vec2 drift=vec2(.0026,.00036)*time;
    vec2 q=world.xz*.0068+drift;
    vec2 flow=textureLod(mist,q*.85,0.).rg;
    q+=flow*.156;
    float p=.48*field(q)+.23*field(q*3.34+drift)+.19*field(q*7.33)+.10*flow.r;
    float alpha=smoothstep(.386,.611,p);
    float shade=field(q+vec2(.017,-.029));
    float silver=smoothstep(-.11,.2,p-shade);
    vec3 fog=horizonColor();
    vec3 col=mix(fog*.4,fog*1.19,alpha)*(.67+.67*silver);
    col+=mix(vec3(.027,.106,.191),vec3(.23,.23,.18),step(.5,daylight))*silver;
    // Thin the bank beyond the southeast falls so its underside doesn't cut
    // a straight line across the sky when looking up from under the bridge.
    float falls=smoothstep(66.,94.,min(world.x,world.z));
    vec3 view=cglCamPos()-world;
    float angle=view.y/max(.5,length(view));
    gate*=mix(1.,.19*alpha,falls*(1.-smoothstep(114.,151.,m))*(1.-smoothstep(.02,.34,angle)));
    gate*=smoothstep(.012,.138,abs(angle));
    float fill=smoothstep(92.,108.,m)*(1.-smoothstep(120.,155.,m));
    gl_FragColor=vec4(col,gate*mix(.12+.67*alpha,.91+.09*alpha,fill)*smoothstep(.0,8.,length(view)));
  }`;

function horizon(noise,sky,foliage){
  const group=new T.Group();
  const uniforms={...sky.material.uniforms,mist:{value:noise},sun:shared.sunDir};
  const mountains=new T.Mesh(ranges(),new T.ShaderMaterial({
    uniforms,vertexShader:distantVS,fragmentShader:distantFS,side:T.DoubleSide,depthWrite:false
  }));
  mountains.renderOrder=4;
  const cloud=new T.Mesh(cloudBank(),new T.ShaderMaterial({
    uniforms,vertexShader:distantVS,fragmentShader:bankFS,
    side:T.DoubleSide,transparent:true,depthWrite:false
  }));
  cloud.material.forceSinglePass=true;
  cloud.renderOrder=1;
  group.add(mountains,cloud,cascade(noise,sky,foliage));
  return group;
}

// The southeast river used to end abruptly at the edge of the map.
// Extend the stream behind the bridge, fold the surface up over a cliff
// and make the foam, spray and water veins follow a continuous UV.
function cascade(noise,sky,foliage){
  const group=new T.Group();
  group.position.set(86,0,86);group.rotation.y=-Math.PI*.75;
  const uniforms={...sky.material.uniforms,sun:shared.sunDir};
  function sheet(nx,ny,fn){
    const g=new T.PlaneGeometry(1,1,nx,ny);
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++)p.setXYZ(i,...fn(p.getX(i)*2,p.getY(i)+.5));
    g.computeVertexNormals();return g;
  }
  function shelf(x,z){
    const detail=fbm(x*.15,z*.15,4);
    const block=fbm(x*.34,z*.24,4);
    const chip=fbm(x*.95,z*.86,3);
    const flank=smooth(3.72,6.82,Math.abs(x)+1.9*(detail-.43));
    const body=smooth(-19,-5,z)*(1-smooth(-1.84,-.36,z))*13.94;
    const spur=(a,b,w,d)=>1-smooth(.27,1.14,Math.hypot((x-a)/w,(z-b)/d)+.58*(.52-block));
    const range=5+spur(-15,-8,10,10)*10+spur(-8,-3,6,9)*5+spur(12,-12,8,10)*6+
        spur(7,2,4,5)*4+spur(20,-4,8,9)*10+spur(-6,6,4,4)*2;
    const eroded=range+detail*7+block*5+chip*1.9-5.2;
    const stepped=eroded+.39*Math.sin(eroded*2.23);
    const span=smooth(-24,-12,z)*(1-smooth(1,11,z-detail*3));
    const height=body+flank*(span*stepped-body*.83);
    const offset=flank*(1.28*(block-.46)+.52*(chip-.5))*smooth(4.42,6.,Math.abs(x));
    return [x+offset,height*(1.-smooth(19,27,Math.abs(x)))-1.1,z+offset*1.45];
  }
  const cliffs=sheet(180,120,(u,v)=>shelf(u*27,v*36-24));
  const rock=new T.ShaderMaterial({
    uniforms:{...uniforms,stone:{value:tex('cliff_c')},bump:{value:tex('cliff_n')},lichen:{value:tex('forest_c')}},
    side:T.DoubleSide,
    vertexShader:distantVS,fragmentShader:common+/* glsl */`
    varying vec3 world,slope;uniform vec3 sun;
    uniform sampler2D stone,bump,lichen;
    void main(){
      vec3 n=-normalize(slope);
      vec3 w=pow(abs(n),vec3(4.));w/=dot(w,vec3(1.));
      vec3 p=world*.19;
      vec3 albedo=texture2D(stone,p.xy).rgb*w.z+texture2D(stone,p.zy).rgb*w.x+texture2D(stone,p.xz).rgb*w.y;
      vec2 a=texture2D(bump,p.xy).rg-.5,b=texture2D(bump,p.zy).rg-.5;
      float moss=smoothstep(.31,.86,n.y+field(p.xy*.34)*1.24-.57);
      n=normalize(n+1.32*(vec3(a,0.)*w.z+vec3(0.,b.yx)*w.x));
      vec3 herbs=texture2D(lichen,p.xz+p.y*.32).rgb*vec3(.41,.92,.81);
      vec3 c=mix(albedo,herbs+vec3(.001,.038,.009),moss);
      vec3 localSun=vec3(sun.z-sun.x,sun.y*1.414,-sun.x-sun.z)*.707;
      float light=.39+.85*max(0.,dot(n,localSun))+.25*max(0.,n.z);
      c*=mix(vec3(.44,.69,.92),vec3(1.22,1.13,1.),step(.5,daylight))*light;
      c+=vec3(.011,.112,.177)*exp(-max(0.,abs(world.x)-4.)*.53)*max(0.,1.-world.y*.058);
      c+=vec3(.013,.024,.027)*moss;
      gl_FragColor=vec4(c,1.);
    }`
  });
  group.add(new T.Mesh(cliffs,rock));
  // Fractured blocks project from the shelves and break up the waterline.
  // Bake them in cliff-local space so the rock texture runs across joints.
  const blocks=[],normals=[],sample=new T.IcosahedronGeometry(1,1);
  const rng=new Rand(373);
  for(let i=0;i<74;i++){
    const d=i%2?1:-1,bank=i<32;
    const x=d*rng.r(4.95,bank?6.23:12),z=rng.r(.65,bank?9:6);
    const [,h]=shelf(x,z);
    const vol=rng.r(.56,1.86);
    const b=sample.clone(),p=b.attributes.position;
    for(let j=0;j<p.count;j++){
      const a=p.getX(j),v=p.getY(j),w=p.getZ(j);
      p.setXYZ(j,a+.22*v,Math.min(.65,v+.09*a),w+.18*a*v);
    }
    b.scale(vol,vol*(bank?.92:1.62),vol*.88).rotateY(rng.r(0,6.28)).rotateZ(rng.r(-.39,.39));
    b.translate(x,bank?-.39:h-.27,z);
    b.computeVertexNormals();
    blocks.push(...p.array);
    for(const value of b.attributes.normal.array)normals.push(-value);
    b.dispose();
  }
  sample.dispose();
  const debris=new T.BufferGeometry();
  debris.setAttribute('position',new T.Float32BufferAttribute(blocks,3));
  debris.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  group.add(new T.Mesh(debris,rock));
  // Reuse the valley tree meshes and wind shaders, with a single batch per
  // part. Each trunk is rooted on a vertex of the actual displaced surface.
  if(foliage){
    const rng=new Rand(915);
    const trees=foliage.trees.children;
    for(const kind of ['pine','sakura']){
      const i=trees.findIndex(t=>t.material===foliage.mats[kind]);
      if(i<1 || trees[i-1].material!==foliage.bark)continue;
      const list=[];
      for(let j=0;j<(kind==='pine'?22:9);j++){
        const side=j%2?1:-1;
        const [x,y,z]=shelf(side*.3*Math.round(rng.r(17,64)),.3*Math.round(rng.r(-39,23)));
        if(y<5.3)continue;
        list.push({x,y:y-.35,z,s:rng.r(.42,.93),sy:rng.r(.88,1.12),ry:rng.r(-3,3),rz:side*.17});
      }
      if(list.length){
        const cluster=new T.Group();
        cluster.position.set(-32,0,-32);
        foliage.put(cluster,[trees[i-1],trees[i]].map(t=>[t.geometry,t.material]),
          list.map(t=>({...t,x:t.x+32,z:t.z+32})),{chunk:64,cast:false});
        group.add(cluster);
      }
    }
  }
  const water=sheet(26,52,(x,v)=>{
    const h=smooth(.38,.966,v);
    const wave=Math.sin(x*19.)*.042+Math.sin(x*29.+h*19.)*.028;
    const z=15.5*(1-smooth(0,.44,v))+.86*(1-h)**3+wave+.58*Math.sin(h*Math.PI)+.24*h-smooth(.91,1,v)*4.7;
    return [x*(4.43+1.27*(1-h)+1.64*(1.-smooth(.0,.37,v))),-.31+h*13.5+wave*1.46*h,z];
  });
  const flow=new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:/* glsl */`
      varying vec2 coord;
      void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:common+/* glsl */`
      varying vec2 coord;
      void main(){
        vec2 p=coord;
        float x=abs(p.x-.5)*2.;
        float run=smoothstep(.227,.42,p.y);
        float spray=exp(-abs(p.y-.409+.068*(field(p*2.)-.5))*16.);
        vec2 uv=vec2(p.x*1.15,p.y*.29+time*.27);
        float y=field(uv)+.34*field(uv*3.);
        float streak=field(uv*vec2(2.,.94)+.4);
        vec3 white=mix(vec3(.43,.94,1.53),vec3(1.4),step(.5,daylight));
        vec3 c=mix(vec3(.013,.131,.207),white,(.26+.8*streak)*smoothstep(.45,.83,y));
        c=mix(vec3(.014,.084,.129)+.074*field(p*3.6+time*.083),c,.036+.83*run);
        float froth=field(p*vec2(2.,3.)+vec2(.0,time*.23));
        c+=white*(spray*(.21+.88*froth)+(.06+froth*.46)*smoothstep(.79,.95,p.y));
        c+=white*smoothstep(.64,.92,field(uv*vec2(12.,2.27)))*.42*run;
        float alpha=1.-smoothstep(.78,1.,x-.2*(streak-.5));
        alpha*=smoothstep(.0,.052,p.y)*(1.-smoothstep(.96,1.,p.y));
        gl_FragColor=vec4(c,alpha*mix(.88,1.,max(spray,smoothstep(.76,.9,p.y))));
      }`
  });
  flow.forceSinglePass=true;
  const river=new T.Mesh(water,flow);
  river.renderOrder=2;
  group.add(river);
  const mist=new T.ShaderMaterial({uniforms,side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:flow.vertexShader,
    fragmentShader:common+/* glsl */`
      varying vec2 coord;
      void main(){
        vec2 p=coord*2.-1.;
        vec2 drift=vec2(.035,-.072)*time;
        float f=field(p*vec2(.43,.21)+drift)*.72+field(p*.88+drift*.73)*.28;
        float fog=smoothstep(.27,.72,f)*(1.-smoothstep(.04,1.,dot(p,p)-.45*(f-.5)));
        gl_FragColor=vec4(.37,.82,1.17,fog*.64);
      }`});
  mist.forceSinglePass=true;
  const spray=new T.Mesh(sheet(12,6,(x,v)=>[x*7.,v*4.-1.15,1.55+1.4*(1.-x*x)+v]),mist);
  spray.renderOrder=3;
  group.add(spray);
  return group;
}

return {firmament,horizon};
})();
const {lumina} = (() => {
/** Lantern procession for the valley. The installation is static in world
 * space. Fish tails, candle flames and small butterflies move on the GPU.
 * Each cell shares one opaque mesh and one additive mesh. */




const PI=Math.PI, TAU=2*PI, gold=[2.13,.816,.092], fire=[4.37,1.759,.33];
const ruby=[2.72,.093,.039], peach=[2.6,.37,.041], jade=[.034,1.50,1.68];
const tint=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

function material(halo,noise){
  return new T.ShaderMaterial({
    defines:halo?{AURA:1}:{}, uniforms:{time:shared.time,light:shared.lampPower,grain:{value:noise}},
    transparent:halo,depthWrite:!halo,side:T.DoubleSide,
    blending:halo?T.AdditiveBlending:T.NormalBlending,
    vertexShader:/* glsl */`
      uniform float time;
      attribute vec3 pigment;
      attribute vec4 motion;
      varying vec3 col;
      varying vec2 st;
      varying float kind, phase;
      void main(){
        vec3 p=position;
        col=pigment; st=uv; kind=motion.x;
        phase=motion.y;
        float t=phase+time;
        float fade=1.-smoothstep(35.,62.,length(p-cglCamPos()));
        #ifdef AURA
          vec4 q=modelViewMatrix*vec4(p,1.);
          q.xy+=st*motion.z;
          q.z+=.08;
          col*=fade*(.903+.097*cos(t*3.43));
          gl_Position=projectionMatrix*q;
        #else
          // 1 scales, 2 fins and ribbon, 3 jewellery, 4 petal, 5 flame, 6 butterfly.
          if(kind<3.5){
            float wave=sin(2.05*time+phase-motion.z*4.35);
            p.y+=motion.w*(.14*sin(t*1.37)+.15*motion.z*wave);
            p.xz+=motion.w*motion.z*motion.z*.19*vec2(wave,cos(t*1.49));
          }else if(kind<5.5){
            p.y+=.028*sin(1.8*time+phase);
            if(kind>4.5) {
              p.y+=motion.w*.053*sin(t*6.43);
              p.x+=motion.w*.03*sin(3.1*t);
            }
          }else{
            p+=vec3(.42*sin(t*1.473),.411*cos(t*1.57),.48*sin(t*.858));
            p.y+=motion.w*sin(time*15.5+phase);
          }
          col*=mix(.49,1.,fade);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        #endif
      }`,
    fragmentShader:/* glsl */`
      uniform float time,light;
      uniform sampler2D grain;
      varying vec3 col;
      varying vec2 st;
      varying float kind,phase;
      void main(){
        #ifdef AURA
          float r=dot(st,st);
          float vig=max(0.,1.-r);
          vec3 c=col*vig*vig*(.068+.233*exp(-13.*r));
        #else
          vec3 c=col;
          if(kind<1.5){
            // Scalloped scales, gilt mouth, silk ribs and painted eyes.
            float s=st.x, a=st.y*6.283185;
            float v=fract(st.y*12.)-.5;
            float band=abs(fract(s*9.+.23*v*v*4.)-.5);
            float edge=1.-smoothstep(.036,.096+min(fwidth(band),.2),band);
            c=mix(c,vec3(2.9,1.4,.31),edge*.71*(1.-smoothstep(.57,.7,s)));
            c*=.919+.163*sin(a*14.)+.134*sin(28.*s-time*1.62+phase);
            c*=.83+.31*texture2D(grain,st*1.72).r;
            float eye=length(vec2((s-.803)*2.48,cos(a)*.56));
            if(eye<.172)c=vec3(4.7,2.61,.59);
            if(eye<.123)c=vec3(.021,.012,.024);
            if(eye<.045)c=vec3(2.1,.99,.48);
            if(s>.961||abs(s-.652)<.017)c=vec3(3.39,1.47,.072);
            if(abs(s-.69)<.014)c=vec3(.592,.094,.01);
            if(eye<.162)c*=.86;
            c*=.66;
          }else if(kind<2.5){
            float strand=sin(st.y*19.+st.x*7.);
            c*=.61+.112*strand;
            if(abs(st.y)>.8)c=vec3(2.59,1.045,.196);
          }else if(kind>3.5){
            c*=.916+.119*sin(3.46*time+phase);
            if(kind<4.5){
              float vein=pow(abs(st.y),4.);
              c*=.34+.288*vein;
              c+=vec3(.48,.126,.028)*pow(st.x,7.);
            }
          }
        #endif
        gl_FragColor=vec4(c*clamp(.52+.44*light,.59,1.26),1.);
      }`
  });
}

function geometry(){
  const pos=[],color=[],uv=[],motion=[],idx=[];
  function vertex(x,y,z,c,u,v,k,seed,flex=0,size=0){
    color.push(...c);uv.push(u,v);motion.push(k,seed,flex,size);
    return pos.push(x,y,z)/3-1;
  }
  function quad(a,b,c,d){idx.push(a,b,c,c,b,d);}
  function mesh(mat,halo){
    if(!idx.length)return;
    const g=new T.BufferGeometry();
    for(const [name,v,size] of [['position',pos,3],['pigment',color,3],['uv',uv,2],['motion',motion,4]])
      g.setAttribute(name,new T.Float32BufferAttribute(v,size));
    g.setIndex(idx);
    g.computeBoundingBox();g.boundingBox.expandByScalar(halo?3.4:1.35);
    g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
    const m=new T.Mesh(g,mat);m.renderOrder=halo?7:0;
    return m;
  }
  return {vertex,idx,quad,mesh};
}

function lumina(noise){
  const group=new T.Group(), cells=new Map(), rng=new Rand(3174);
  group.name='lumina';
  const solid=material(false,noise), halo=material(true,noise);
  function cell(x,z){
    const k=Math.floor((x+12)/24)+','+Math.floor((z+12)/24);
    if(!cells.has(k))cells.set(k,[geometry(),geometry()]);
    return cells.get(k);
  }
  function aura(x,y,z,c,size,seed){
    const h=cell(x,z)[1];
    const emit=(u,v)=>h.vertex(x,y,z,c,u,v,0,seed,size);
    h.quad(emit(-1,-1),emit(1,-1),emit(-1,1),emit(1,1));
  }
  function carp(x,y,z,yaw,size,silk){
    const a=Math.cos(yaw),b=Math.sin(yaw),seed=rng.n()*TAU;
    const g=cell(x,z)[0];
    const point=(u,v,w,c,s,t,k=1)=>g.vertex(x+size*(a*u-b*w),y+v*size,z+size*(a*w+b*u),
      c,s,t,k,seed,Math.max(0,-u*.632),size);
    const rings=16, sides=16;
    for(let i=0;i<=rings;i++){
      const t=i/rings,u=1.98*t-.953;
      const width=.52*Math.pow(Math.sin(t*PI),.612)*(.753+.43*t);
      for(let j=0;j<=sides;j++){
        const q=j/sides,angle=q*TAU;
        const body=tint(silk,fire,.045+.412*Math.pow((1-Math.cos(angle))*.5,3));
        const v=point(u,width*Math.cos(angle)+.08*Math.sin(t*PI),width*Math.sin(angle),body,t,q);
        if(i&&j)g.quad(v-sides-2,v-sides-1,v-1,v);
      }
    }
    // Twin swallow tails and folded side fins. The narrow inner strands
    // extend past the broad lobes and trail behind the fish in the breeze.
    for(const d of [-1,1])for(let k=0;k<3;k++){
      for(let i=0;i<=9;i++){
        const t=i/9,q=Math.sin(t*PI);
        const len=k===0?1.05:k===1?1.88:.754;
        const width=k===1?.048*(1-t*.72):.195*q+.033*(1-t);
        for(const e of [-1,0,1]){
          const u=(k===2?.37:-.727)-t*len;
          const w=d*(k===2?.341+.532*t:k===1?.14+t*.57:.092+t*.39)+width*e;
          const h=(k===2?-.09+.13*q:.051+.31*t+.174*d*q)+.403*e*width;
          const v=point(u,h,w,tint(k===1?gold:silk,gold,t*.81),t,e,2);
          if(i&&e>-1)g.quad(v-4,v-3,v-1,v);
        }
      }
    }
    // Pleated dorsal crest and a knotted pendant distinguish the flying
    // lanterns from the small live fish in the water.
    for(let i=0;i<=10;i++){
      const t=i/10,u=-.58+.813*t, rise=Math.sin(t*PI)**.55;
      const lower=.461+.15*t;
      const v=point(u,lower,.018,silk,t,-1,2);
      point(u-.216*rise,lower+.298*rise,.048,tint(silk,gold,.59),t,1,2);
      if(i)g.quad(v-2,v-1,v,v+1);
    }
    for(const [offset,radius,dye] of [[.328,.041,gold],[.5,.036,gold],
      [.537,.091,fire],[.632,.039,gold],[.664,.05,ruby],[.994,.089,ruby],[1.027,.092,gold]]){
      for(let i=0;i<=6;i++){
        const a=TAU*i/6;
        const v=point(.319+radius*Math.sin(a),-offset,radius*Math.cos(a),dye,0,0,3);
        if(i&&offset>.33)g.quad(v-8,v-7,v-1,v);
      }
    }
    for(let i=0;i<6;i++) {
      const s=i/6,u=-1.58-s*2.1;
      const c=point(u,.124+s*.32,.06,gold,0,0,3),w=.071*(1-s*.65);
      for(const [a,b] of [[-1,0],[0,1],[1,0],[0,-1]])point(u+a*w,.124+s*.32+b*w,.06+b*w,fire,0,0,3);
      g.quad(c+1,c+2,c+4,c+3);
    }
    aura(x,y,z,silk,2.846*size,seed);
  }

  function lotus(x,z,r,rose){
    const y=WATER_Y+.052,seed=rng.n()*TAU;
    const g=cell(x,z)[0];
    for(let tier=0;tier<2;tier++)for(let j=0;j<8;j++){
      const a=seed+(j+tier*.5)*TAU/8,c=Math.cos(a),s=Math.sin(a);
      for(let i=0;i<=4;i++){
        const t=i/4, bend=t*t;
        const u=.04+t*(tier?.621:.922)-bend*(tier?.216:.102);
        const w=.26*Math.sin(t*PI)**.61+.031*(1-t);
        const h=.027+t*.111+bend*(tier?.51:.22);
        for(const k of [-1,0,1]){
          const pigment=tint(rose,fire,Math.min(1,(1-t)**3+.081*tier+(k===0?.062:0)));
          const v=g.vertex(x+(u*c-k*w*s)*r,y+(h-.08*Math.abs(k)*w)*r,z+(u*s+k*w*c)*r,
            pigment,t,k,4,seed);
          if(k>-1&&i)g.quad(v-4,v-3,v-1,v);
        }
      }
    }
    for(const [dy,d] of [[0,.12],[.4,.221],[.673,.103],[.928,0]]){
      for(let j=0;j<=7;j++){
        const a=j*TAU/7;
        const v=g.vertex(x+Math.sin(a)*r*d,y+dy*r,z+Math.cos(a)*r*d,fire,0,0,5,seed,0,dy);
        if(dy&&j)g.quad(v-9,v-8,v-1,v);
      }
    }
    aura(x,y+.367*r,z,tint(rose,gold,.391),2.37*r,seed);
  }
  function moths(x,y,z,count){
    for(let i=0;i<count;i++){
      const seed=rng.r(0,TAU),a=seed*1.78,c=Math.cos(a),s=Math.sin(a);
      const u=x+rng.r(-1.64,1.64),v=y+rng.r(-.242,1.022),w=z+rng.r(-1.28,1.28);
      const g=cell(u,w)[0],scale=rng.r(.105,.246);
      for(const sign of [-1,1]){
        const wing=(p,q,col)=>g.vertex(u+scale*(p*c-sign*q*s),v+scale*q*.42,w+scale*(p*s+sign*q*c),
          col,0,0,6,seed,0,scale*q*.72);
        const k=wing(-.38,0,gold);
        wing(.01,.76,fire);wing(.82,.94,fire);wing(.31,.26,gold);
        wing(-.31,.72,gold);wing(-.71,.65,peach);
        g.idx.push(k,k+1,k+2,k,k+2,k+3,k,k+5,k+4,k,k+4,k+1);
      }
      aura(u,v,w,[.72,.319,.037],.964,seed);
    }
  }

  // Preserve the creek's crossing, neutral camps and the stealth patches.
  // Offset successive coves so players can still read the river in silhouette.
  for(const sign of [-1,1]){
    for(let t=-89+(sign===1?0:3);t<90;t+=rng.r(5.61,10.4)){
      const rose=rng.n()<.63?[1.937,.034,.419]:[.063,.921,1.288];
      for(let i=0;i<4;i++){
        const v=t+i*1.61, u=riverOffset(v)+sign*rng.r(2.487,4.98);
        const x=(v+u)*Math.SQRT1_2,z=(v-u)*Math.SQRT1_2;
        if(bushAt(x,z)||laneDist(x,z)<1.04||pitDist(x,z)<1.16||groundY(x,z)>WATER_Y-.045)continue;
        lotus(x,z,i===1?.973:rng.r(.428,.743),rose);
        if(i===1)moths(x,.5,z,3);
      }
    }
  }

  for(const [i,f] of FOUNTAINS.entries()){
    const side=i?-1:1;
    // The procession curves round the rear escarpment of the fountain.
    // Its centre, the three exits and the camera approach remain open.
    for(const [dx,dz,root,size] of [[-5.89,-4.66,3.806,1.428],[-7.14,-2.3,4.71,.903],
      [-5.19,-8.9,2.67,.819],[10.61,6.41,3.16,1.062],[13.23,6.23,3.51,.736]]){
      const x=f.x+dx*side,z=f.z+dz*side;
      const y=Math.max(root+1.26,groundY(x,z)+1.742);
      carp(x,y,z,(dx<0?-.99:-.183)+(i?PI:0),size,i?(size>1?ruby:peach):(size>1?jade:peach));
      moths(x,y-.86,z,5);
    }
  }
  function margin(x,z,r,pattern,angle){
    let best=Infinity,point;
    for(let i=0;i<24;i++){
      const a=angle+i*TAU/24,u=x+Math.cos(a)*r,v=z+Math.sin(a)*r;
      if(walkSdf(u,v)<.43||laneDist(u,v)<.12||baseDist(u,v)<-.5||
         bushAt(u,v)||riverDist(u,v)<6.96||Math.max(Math.abs(u),Math.abs(v))>69)continue;
      const h=groundY(u,v);
      const score=Math.abs(h-2.625)+Math.sin(a)*1.42;
      if(score<best){best=score;point=[u,h,v,a];}
    }
    if(!point)return;
    const [u,h,v,a]=point;
    const yaw=a+PI*.5;
    carp(u,h+2.24,v,yaw,1.102,pattern);
    carp(u-Math.cos(yaw)*2.45,h+1.34,v-Math.sin(yaw)*2.45,yaw-.212,.651,peach);
    moths(u,h+.924,v,7);
  }
  for(const c of CAMPS)if(!c.epic)margin(c.x,c.z,c.r+1.15,c.type==='azure'?jade:ruby,.124);
  for(const t of TOWERS)if(t.tier<4)margin(t.x,t.z,7.383,t.team?ruby:jade,1.24);
  // The scene is also rendered by a separate free-flight camera. Measure
  // range from the camera in each pass, independently of the player's hero.
  for(const pair of cells.values()){
    const pairGroup=new T.Group(), lod=new T.LOD();
    const center=new T.Box3();
    pair.forEach((g,i)=>{
      const m=g.mesh(i?halo:solid,!!i);
      if(m){pairGroup.add(m);center.union(m.geometry.boundingBox);}
    });
    if(!pairGroup.children.length)continue;
    center.getCenter(lod.position);
    pairGroup.position.copy(lod.position).negate();
    lod.addLevel(pairGroup,0);
    lod.addLevel(new T.Group(),65,.08);
    group.add(lod);
  }
  return group;
}


return {lumina};
})();
const {wingedFlock} = (() => {
/** Two instanced flocks. Wings hinge at the shoulder, then bend toward
 * the tips. The body, neck, trailing legs and antennae stay rigid. */


function model(crane){
  const pos=[],tint=[],bend=[],ids=[];
  const tmp=new T.Color(),v=new T.Vector3();
  function point(x,y,z,color,flex=0){
    pos.push(x,y,z);
    tmp.set(color);
    tint.push(tmp.r,tmp.g,tmp.b);
    bend.push(flex);
    return pos.length/3-1;
  }
  // A curved fan of primary and secondary feathers on a common leading edge.
  function sheet(side,n,m,sample){
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const [x,y,z,c]=sample(i/n,j/m);
      const a=point(side*x,y,z,c,1);
      if(i&&j){
        let b=a-n-1;
        if(side<0)ids.push(a,b-1,b,a,a-1,b-1);
        else ids.push(a,b,b-1,a,b-1,a-1);
      }
    }
  }
  function oval(x,y,z,w,h,d,color,pitch=0){
    const g=new T.SphereGeometry(1,8,5);
    g.scale(w,h,d);g.rotateX(pitch);g.translate(x,y,z);
    const start=pos.length/3,p=g.attributes.position;
    for(let i=0;i<p.count;i++)point(...v.fromBufferAttribute(p,i).toArray(),color);
    for(const i of g.index.array)ids.push(start+i);
    g.dispose();
  }
  const pearl=0xfff9e9,ink=0x152338,gold=0xf8ba64;
  if(crane){
    oval(0,0,-.03,.061,.057,.163,pearl);
    oval(0,.012,-.15,.05,.028,.104,ink,-.13);
    oval(0,.027,.175,.021,.022,.127,pearl,-.2);
    oval(0,.047,.24,.017,.016,.074,ink,-.19);
    oval(0,.06,.31,.033,.031,.045,pearl);
    oval(0,.081,.312,.024,.013,.03,0xe42c28);
    oval(0,.051,.379,.014,.012,.06,gold,.096);
    for(const s of [-1,1]){
      oval(.028*s,.063,.327,.007,.008,.009,ink);
      oval(.022*s,-.019,-.257,.006,.006,.147,ink,-.028);
      sheet(s,14,5,(u,t)=>[
        .024+.396*u,.012+Math.sin(u*3.14)*.045+.018*Math.sin(t*Math.PI),
        .092+.024*Math.sin(u*4)-.04*u-(.20-.103*u*u)*t,t>.89?0xbabdbd:pearl
      ]);
      for(let i=0;i<14;i++){
        const a=i/14,b=Math.max(0,a-.51)*2.4;
        sheet(s,4,4,(u,t)=>{
          const w=(u-.5)*(.8+Math.sin(t*3.14)*.53-.74*t*t)*.043;
          const l=.168-.018*Math.cos(a*9);
          return [.053+.37*a+w+Math.sin(b)*l*t,
            .009+.04*Math.sin(a*3.14)-.052*t*t+.01*Math.sin(u*3.14)+.005*a,
            .007+.044*Math.sin(a*4)-Math.cos(b)*l*t+w*b+.012*i/14,
            t<.26?pearl:t<.5?0xc2cdda:i<6?0x435775:ink];
        });
      }
    }
  }else{
    oval(0,.007,0,.024,.026,.184,0x785144);
    for(const s of [-1,1]){
      oval(.023*s,.041,.174,.004,.005,.08,ink,-.4);
      for(const hind of [false,true]){
        sheet(s,20,12,(u,t)=>{
          const a=(u-.5)*(hind?2.04:1.67)+(hind?-.87:.51);
          const curve=Math.sin(Math.PI*u);
          const r=t*((hind?.17:.23)+curve*.18+Math.cos(u*31)*.012);
          const x=.009+Math.cos(a)*r,z=(hind?-.032:.032)+Math.sin(a)*r;
          const eye=Math.hypot(u-.56,t-.73);
          const shade=t>.95||u<.02||u>.98?0x393754:
            eye<.115?eye<.065?pearl:ink:t>.83&&Math.sin(u*30)>.45?pearl:
            t<.23||t>.82?0x4f7ca5:Math.sin(u*30)>.81?0x88aecc:0xfff5df;
          return [x,.04*curve*t+.01*Math.sin(u*11),z,shade];
        });
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setIndex(ids);
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(tint,3));
  g.setAttribute('wing',new T.Float32BufferAttribute(bend,1));
  g.computeVertexNormals();
  return g;
}
function wingedFlock(n,crane){
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.78});
  mat.customProgramCacheKey=()=>crane?'silk-crane':'garden-butterfly';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.flyTime=shared.time;
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>',`#include <common>
        attribute float wing, birdPhase;
        uniform float flyTime;`)
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        float reach=abs(position.x);
        float a=flyTime*`+(crane?'4.7':'19.')+`+birdPhase-reach*1.34;
        float theta=wing*(`+(crane?'.09+sin(a)*(.33+.25*sin(flyTime*.89))':'.48+sin(a)*.87')+`);
        float cs=cos(theta),sn=sin(theta)*sign(position.x);
        mat2 hinge=mat2(cs,sn,-sn,cs);
        objectNormal.xy=hinge*objectNormal.xy;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        transformed.xy=hinge*position.xy;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*'+(crane?'.19;':'.62;'));
  };
  const mesh=new T.InstancedMesh(model(crane),mat,n);
  mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const phase=new T.InstancedBufferAttribute(new Float32Array(n),1);
  mesh.geometry.setAttribute('birdPhase',phase);
  const tints=[0x91ebff,0xffb3e0,0xffce69,0xf9ffef].map(c=>new T.Color(c));
  const fade=new T.Vector3();
  const bounds=new T.Sphere(new T.Vector3(),crane?2.55:.27);
  // Do not pay the feather geometry cost for out-of-frame birds. Keep
  // each animal's phase independent of its slot in the visible batch.
  mesh.userData.update=(fn,t,frustum,eye)=>{
    let count=0;
    for(let i=0;i<n;i++){
      const m=fn(t,i);
      bounds.center.setFromMatrixPosition(m);
      if(frustum && !frustum.intersectsSphere(bounds))continue;
      if(crane&&eye){
        const distance=eye.distanceToSquared(bounds.center);
        if(distance<10)continue;
        if(distance<36)m.scale(fade.setScalar(T.MathUtils.smoothstep(distance,10,36)));
      }
      if(!crane)mesh.setColorAt(count,tints[i%4]);
      phase.setX(count,i*2.38);
      mesh.setMatrixAt(count++,m);
    }
    mesh.count=count;
    mesh.visible=count>0;
    phase.needsUpdate=mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  };
  return mesh;
}

return {wingedFlock};
})();
const {shoals} = (() => {
/** Brocade carp in the deep pools. One mesh, including the two-lobed
 * tails, pectoral fins and the thin wakes just under the water surface. */




function shoals(){
  const pos=[],index=[],uv=[],centres=[],motion=[],R=new Rand(412);
  function add(x,y,z,u,v){pos.push(x,y,z);uv.push(u,v)}
  function strip(start,n,m){
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      const a=start+i*(m+1)+j;
      index.push(a,a+m+1,a+1,a+1,a+m+1,a+m+2);
    }
  }
  const sections=[[.57,.003],[.51,.077],[.42,.125],[.31,.145],[.12,.151],[-.1,.133],[-.31,.071],[-.46,.03]];
  for(const [z,r] of sections){
    for(let i=0;i<=12;i++){
      const a=i*Math.PI/6;
      add(r*Math.sin(a),r*.71*Math.cos(a),z,i/12,0);
    }
  }
  strip(0,sections.length-1,12);
  for(const s of [-1,1]){
    for(const tail of [true,false]){
      const at=pos.length/3;
      for(let j=0;j<=7;j++){
        const a=j/7;
        for(let v=0;v<=1;v++){
          const x=tail?.014+a*(.048+v*.26):.09+a*(.14+v*.11);
          const z=tail?-.4-a*(.28+v*.21):.282-a*.362+v*(.084-.21*a);
          add(x*s,.055*a*(1-a)+.026*v,z,a,1);
        }
      }
      strip(at,7,1);
    }
    const at=pos.length/3;
    for(let j=0;j<=12;j++){
      const t=j/12;
      for(const d of [-1,1])add(s*(.105+.33*t+.015*d),.13,.48-1.14*t,t,2);
    }
    strip(at,12,1);
  }
  // Check the sweep of each elliptical route against the actual bed.
  for(let t=-85;t<89;t+=R.r(5,8.2)){
    const off=riverOffset(t)+R.r(-1.46,1.46);
    const x=(t+off)*Math.SQRT1_2,z=(t-off)*Math.SQRT1_2;
    if(pitDist(x,z)<2)continue;
    const safe=[-1,0,1].every(i=>[-1,0,1].every(j=>groundY(x+i*2,z+j*2)<WATER_Y-.27));
    if(!safe)continue;
    const speed=R.r(.29,.51)*Math.sign(R.n()-.5),base=R.r(0,6);
    for(let j=0;j<4;j++){
      centres.push(x,WATER_Y-.132,z,R.r(.67,1.23));
      motion.push(speed,base+.79*j,1.46+j*.337,j);
    }
  }
  const g=new T.InstancedBufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('pool',new T.InstancedBufferAttribute(new Float32Array(centres),4));
  g.setAttribute('route',new T.InstancedBufferAttribute(new Float32Array(motion),4));
  g.setIndex(index);g.instanceCount=motion.length/4;
  const m=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{time:shared.time},vertexShader:/* glsl */`
      uniform float time;
      attribute vec4 pool,route;
      varying vec2 st;
      varying vec3 local;
      varying float variant;
      void main(){
        float a=route.y+time*route.x;
        vec2 dir=sign(route.x)*normalize(vec2(-sin(a),.48*cos(a)));
        vec2 p=route.z*vec2(cos(a),.48*sin(a));
        vec3 body=position;
        body.x+=sin(time*5.3+body.z*5.+route.y)*pow(max(.0,.46-body.z),1.7)*.099;
        p+=pool.w*(body.z*dir+body.x*vec2(-dir.y,dir.x));
        p=vec2(p.x+p.y,p.x-p.y)*.7071;
        vec3 w=pool.xyz+vec3(p.x,body.y*pool.w,p.y);
        st=uv;local=position;variant=route.w;
        gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
      }`,
    fragmentShader:/* glsl */`
      varying vec2 st;
      varying vec3 local;
      varying float variant;
      void main(){
        vec3 color=variant<.5?vec3(.1,1.7,1.84):vec3(2.85,.67,.037);
        if(st.y>1.5){ gl_FragColor=vec4(.38,.97,1.,.55*sin(st.x*3.14159));return; }
        if(st.y>.5){ gl_FragColor=vec4(color*.87,.86-.55*st.x);return; }
        float fleck=sin(local.z*21.+variant*2.3+sin(local.x*17.))+sin(local.x*12.-variant);
        color=mix(color,vec3(1.53,1.45,.99),smoothstep(.22,.62,fleck));
        float eye=length(vec2(abs(local.x)-.097,local.z-.427));
        color*=.76+local.y*3.7+.06*sin(local.z*157.+sin(local.x*75.));
        gl_FragColor=vec4(mix(vec3(.018),color,smoothstep(.019,.03,eye)),.97);
      }`
  });
  m.forceSinglePass=true;
  const model=new T.Mesh(g,m);
  model.frustumCulled=false;model.renderOrder=0;
  return model;
}

return {shoals};
})();
const {blooms} = (() => {
/** Lilies in small drifts and cascading blossom clusters. The same folded
 * petals are shaded face by face, with a translucent ridge and a gold eye. */





function blooms(boughs){
  const R=new Rand(32435),pos=[],uv=[],indices=[],data=[],state=[];
  const put=(x,y,z,s,color,seed=0,angle=0)=>{
    data.push(x,y,z,s);state.push(color,seed,angle,R.r(0,6.28));
  };
  // Petal edges curl back towards the centre.
  for(let i=0;i<5;i++){
    const start=pos.length/3;
    const a=i*Math.PI*.4,ca=Math.cos(a),sa=Math.sin(a);
    for(const [r,w,h] of [[0,0,.17],[.62,-.42,.42],[.61,0,.29],[.62,.42,.42],[1.05,0,.56]]){
      pos.push(r*ca-w*sa,h,r*sa+w*ca);
      uv.push(r,w*2.34);
    }
    for(const j of [0,1,2,0,2,3,1,4,2,2,4,3])indices.push(start+j);
  }
  const root=pos.length/3;
  for(let i=0;i<3;i++){
    const a=i*2.094;
    pos.push(.065*Math.sin(a),-1.8,.065*Math.cos(a),.072*Math.sin(a),.21,.072*Math.cos(a));
    uv.push(-1.,0.,-1.,0.);
    const t=root+i*2,k=root+(i+1)%3*2;
    indices.push(t,k,t+1,k,k+1,t+1);
  }
  const g=new T.InstancedBufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
  // Choose one tint for each drift, leaving the walkable lane and stealth
  // volumes completely clear. Vary scale and inclination within the drift.
  const bed=(x,z,count,color)=>{
    for(let j=0;j<count;j++){
      const a=j*2.4,r=R.r(.1,1.68),u=x+r*Math.cos(a),v=z+r*Math.sin(a);
      if(bushAt(u,v)||laneDist(u,v)<.09||baseDist(u,v)<-1.5)continue;
      const y=groundY(u,v);
      if(y<-.27)continue;
      put(u,y+R.r(.058,.138),v,R.r(.090,.16),color,0,R.r(-.52,.52));
    }
  };
  for(let i=0;i<1400;i++){
    const x=R.r(-71,71),z=R.r(-71,71),lane=laneDist(x,z),rd=riverDist(x,z);
    if(lane<.15 || (lane>3.2 && walkSdf(x,z)<.12 && Math.abs(rd-RIVER_HW)>1.35))continue;
    if(rd<RIVER_HW-1)continue;
    bed(x,z,13,rd<RIVER_HW+1.5?1:R.pick([0,1,2,3]));
  }
  for(const [x,z] of SPOTS)for(let k=0;k<8;k++){
    bed(x+3*Math.cos(k*.785),z+3*Math.sin(k*.785),15,k%3?1:0);
  }
  for(const {x,y,z,s,sy} of boughs){
    if(Math.max(Math.abs(x),Math.abs(z))>76||R.n()>.61)continue;
    const phase=R.r(0,6.28),color=R.pick([0,0,2]);
    for(let j=0;j<13;j++){
      const a=phase+R.r(-1.2,1.2),length=R.r(.62,2.36);
      const r=R.r(1.32,2.08);
      for(let i=0;i<11;i++){
        const t=i*.1,q=a+t*.056,d=s*(r+.095*Math.sin(i*2.4));
        put(x+Math.cos(q)*d,y+(4.15*sy-length*t)*s,z+Math.sin(q)*d,
          s*(.19-.109*t),color,t+.01,1.23+t*.63);
      }
    }
  }
  const m=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{time:shared.time,sun:shared.sunCol,wind:shared.wind,light:shared.sunDir},
    vertexShader:/* glsl */`
      attribute vec4 bud,param; uniform float time,wind;uniform vec3 light;
      varying vec3 tint; varying vec2 st;
      void main(){
        vec3 p=position;
        float a=param.w,r=param.z;

        p.yz=mat2(cos(r),sin(r),-sin(r),cos(r))*p.yz;
        p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz;
        if(uv.x<0.) {
          p=position;
          if(param.y>0.) p.y=-p.y;
        }
        if(param.y==0.) p.x+=wind*.096*sin(1.82*time+bud.x+bud.z*.41)*clamp(position.y+1.,0.,1.);
        float facing=dot(normalize(p+vec3(.0,1.36,.0)),light);
        p=bud.xyz+bud.w*p;
        p.x+=param.y*.17*sin(time*1.41+bud.x*.44+bud.z*.41);
        p.z+=param.y*.11*cos(time*.94+bud.x*.4);
        tint=param.x<.5?vec3(1.04,.19,.42):param.x<1.5?vec3(.067,.82,1.34):
             param.x<2.5?vec3(.52,.23,1.1):vec3(1.21,.51,.082);
        tint*=(.78+.19*sin(a*3.)+.22*param.y)*(.82+.36*facing);
        st=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:/* glsl */`
      varying vec3 tint; varying vec2 st;uniform vec3 sun;
      void main(){
        vec3 c=mix(tint,vec3(1.27,1.04,.89),.41*st.x*st.x);
        c*=.62+.18*st.y+.19*sun;
        float veins=sin(st.y*17./max(.32,st.x+.21));
        c*=.86+.11*veins+.15*smoothstep(.53,.99,abs(st.y));
        c+=vec3(.27,.17,.13)*(1.-smoothstep(.01,.07,abs(st.y)))*st.x;
        c+=vec3(1.43,.74,.1)*(1.-smoothstep(.16,.31,st.x));
        gl_FragColor=vec4(st.x<0.?vec3(.04,.164,.072):c,1.);
      }`
  });
  // Subdivide instances geographically for CPU frustum culling. Do not
  // submit the entire forest to draw the closest bank.
  const chunks=new Map(),group=new T.Group();
  for(let i=0;i<data.length;i+=4){
    const key=Math.floor(data[i]/27)+','+Math.floor(data[i+2]/27);
    if(!chunks.has(key))chunks.set(key,{a:[],b:[],bounds:new T.Box3()});
    const bucket=chunks.get(key);
    bucket.a.push(...data.slice(i,i+4));bucket.b.push(...state.slice(i,i+4));
    bucket.bounds.expandByPoint(new T.Vector3(data[i],data[i+1],data[i+2]));
  }
  for(const {a,b,bounds} of chunks.values()){
    const geo=new T.InstancedBufferGeometry();
    geo.setAttribute('position',g.attributes.position);geo.setAttribute('uv',g.attributes.uv);
    geo.setIndex(g.index);
    geo.setAttribute('bud',new T.InstancedBufferAttribute(new Float32Array(a),4));
    geo.setAttribute('param',new T.InstancedBufferAttribute(new Float32Array(b),4));
    geo.instanceCount=a.length/4;
    geo.userData.cellBounds=bounds.clone();
    geo.boundingSphere=bounds.expandByScalar(.7).getBoundingSphere(new T.Sphere());
    const mesh=new T.Mesh(geo,m);
    group.add(mesh);
  }
  return group;
}

return {blooms};
})();
const {crown} = (() => {
/** A single batch for a tower's light well, ribbon streamers, luminous
 * motes and floor inlay. All distances refer to the local tower pedestal. */


const vs=/* glsl */`
 uniform float time, hot, royal, scale, seed;
 varying vec2 uv0;
 varying vec3 data;
 const float TAU=6.2831853;
 void main(){
   float u=position.x,v=position.y,id=position.z;
   float t=time*.81+seed;
   float a=TAU*u;
   float k=fract(sin(id*187.31+3.)*381.228);
   float strength=1.;
   vec3 p;
   vec2 offset=vec2(0.);
   float mainRadius=mix(2.33,6.12,royal);
   float top=mix(6.,5.8,royal);
   if(id<.5){
     // Mosaic at the ground, inside the actual footprint.
     float r=mainRadius*(.86+.18*v);
     p=vec3(sin(a)*r,.105,cos(a)*r);
   }else if(id<1.5){
     float f=v*.5+.5;
     float r=(1.04-.83*f)*mix(.77,1.91,royal);
     p=vec3(sin(a)*r,mix(5.5,3.,royal)+f*mix(6.6,16.,royal),cos(a)*r);
   }else if(id<6.5){
     // Layered gold-lined crescents spiral toward the peak.
     float spin=id<4.?1.:-1.;
     a=u*3.64+id*2.52+t*spin*(.84+.2*k);
     float r=mainRadius*(.92-.55*u+.04*sin(6.28*u));
     float height=mix(.44+u*6.72,.68+u*9.,royal);
     float flutter=sin(8.*u+t*1.35+id)*.31;
     float width=mix(.34,.52,royal)*v*(.17+.83*sin(u*3.14));
     p=vec3(sin(a)*(r+width*.6),height+flutter+width,cos(a)*(r+width*.6));
     strength=.69+.31*cos(t*1.13+id);
   }else{
     // Tiny rising sparks and eight-pointed glints.
     float f=fract(k*67.+time*(.104+.13*k));
     a=k*76.+t*(.34+.25*k)+f*2.;
     float r=mainRadius*(.35+.65*fract(k*783.))*(1.-.43*f);
     p=vec3(sin(a)*r,.24+f*mix(9.,14.,royal),cos(a)*r);
     float size=(.04+.15*k)*(.8+.54*royal);
     offset=vec2(u*2.-1.,v)*size;
     strength=pow(max(0.,sin(f*3.14159)),.78)*(.69+.31*sin(time*6.+k*310.));
   }
   vec4 mv=modelViewMatrix*vec4(p*scale,1.);
   mv.xy+=offset;
   uv0=position.xy;
   // Keep the long plume clear of the top-down view.
   float side=length((cameraPosition-modelMatrix[3].xyz).xz)/max(1.,length(cameraPosition-modelMatrix[3].xyz));
   if(id>.5&&id<1.5)strength*=smoothstep(.25,.78,side);
   data=vec3(id,strength*smoothstep(1.,6.,-mv.z),k);
   gl_Position=projectionMatrix*mv;
 }`;
const fs=/* glsl */`
 uniform vec3 dye;
 uniform float hot,time,royal,seed;
 varying vec2 uv0;
 varying vec3 data;
 float fil(float d,float w){return 1./(1.+d*d/(w*w));}
 void main(){
   float id=data.x,u=uv0.x,v=uv0.y,x=abs(v);
   float t=time*.72+seed;
   vec3 gold=vec3(1.46,.74,.16);
   vec3 c;
   if(id<.5){
     float a=u*6.2831853;
     float steps=mix(8.,16.,royal);
     vec2 q=vec2(fract(u*steps+.022*t)-.5,v*.53);
     float diamond=fil(abs(q.x)+abs(q.y)-.27,.013);
     float pulse=pow(max(0.,cos(a*3.-time*2.)),8.);
     float arc=.23+fil(x-.7,.062)+.24*fil(x-.84,.04);
     c=gold*diamond*(.41+pulse)+dye*arc*(.41+.64*pulse);
     c*=1.-smoothstep(.84,1.,x);
   }else if(id<1.5){
     float f=.5+.5*v;
     float mote=sin(6.283185*u*12.+sin(6.*f-time)*1.27);
     float shaft=pow(1.-f,2.)*smoothstep(0.,.22,f);
     c=dye*shaft*(.25+.48*mote*mote+.72*hot);
   }else if(id<6.5){
     float silk=fil(v,.29)*.24+fil(v,.045)*1.28;
     float border=fil(x-.42,.041);
     float run=pow(max(0.,cos(u*6.-t*2.23+id)),12.);
     c=(dye*silk+gold*border*.62)*sin(u*3.14159)*(.52+run*1.53);
   }else{
     vec2 q=abs(vec2(2.*u-1.,v));
     float r=dot(q,q);
     float glint=exp(-12.*r)+exp(-2.8*r-83.*q.x*q.y);
     c=mix(gold,dye,step(.46,data.z))*glint*2.7*(1.-smoothstep(.54,1.,r));
   }
   gl_FragColor=vec4(c*data.y*(.83+.93*hot+.19*royal),1.);
 }`;

function crown(entry){
  const u=entry.u,royal=u.tier===4;
  const pos=[],index=[];
  for(let layer=0;layer<(royal?105:51);layer++){
    const segments=layer<2?92:layer<7?46:1;
    for(let i=0;i<=segments;i++){
      const a=pos.length/3;
      pos.push(i/segments,-1,layer,i/segments,1,layer);
      if(i>0)index.push(a-2,a-1,a,a,a-1,a+1);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setIndex(index);
  geo.boundingSphere=new T.Sphere(new T.Vector3(0,royal?8:6,0),royal?12:9);
  const mat=new T.ShaderMaterial({vertexShader:vs,fragmentShader:fs,
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    uniforms:{time:shared.time,hot:(entry.hotU={value:0}),royal:{value:royal?1:0},
      seed:{value:u.x*.274+u.z*.081},scale:{value:royal?1:1+(u.tier-1)*.08},
      dye:{value:new T.Color(u.team?0xff4025:0x23d4ff)}}});
  mat.forceSinglePass=true;
  const mesh=new T.Mesh(geo,mat);
  mesh.renderOrder=5;
  entry.g.add(mesh);
  entry.beam=mesh;
}

return {crown};
})();
const {guardian} = (() => {
/** Coiled jade guardian. One sculpt per faction, reused by the tour and matches.
 * The ridged scales are laid out against a continuous spine frame so that
 * the fins stay on the back even as the tail reverses direction. */


const V=(x,y,z)=>new T.Vector3(x,y,z);
const golden=new T.Color(1.64,1.27,.84);
const pearl=new T.Color(1.61,1.39,1.07);
const profile=[
  [-4.27,5.69,1.46],[-4.51,5.48,.09],[-4.29,4.53,-1.96],
  [-2.31,3.44,-4.08],[.27,3.07,-4.54],[2.81,3.91,-3.68],
  [4.32,4.3,-1.21],[4.74,3.74,1.08],[3.67,2.69,3.2],
  [1.46,2.02,4.47],[-.96,1.88,4.54],[-2.76,2.49,4.09],
  [-3.49,3.22,4.06],[-3.22,3.75,4.34]
];
const curve=new T.CatmullRomCurve3(profile.map(a=>V(...a)));
const spine=t=>curve.getPointAt(Math.min(1,Math.max(0,t)));
const radius=t=>.71*(1-.88*t**1.7);
const axis=V(0,1,0);
function frame(t){
  const Tn=curve.getTangentAt(t),B=Tn.clone().cross(axis).normalize();
  const up=B.clone().cross(Tn);
  return (a,h)=>spine(t).addScaledVector(up,h*Math.cos(a)).addScaledVector(B,h*Math.sin(a));
}
function scales(){
  const positions=[],indices=[];
  for(let i=0;i<73;i++){
    const t=i/76;
    const f=frame(t),r=radius(t);
    for(let j=0;j<11;j++){
      const a=j*Math.PI*2/11+(i%2)*.285;
      const id=positions.length/3;
      const offset=.007*(.56+r);
      const tip=frame(t+offset*1.7);
      const root=frame(Math.max(0,t-offset));
      for(const p of [root(a,.91*r),f(a-.358,.97*r),f(a,1.16*r),f(a+.358,.97*r),tip(a,r*1.045)]){
        positions.push(p.x,p.y,p.z);
      }
      for(const k of [0,2,1,0,3,2,1,2,4,2,3,4])indices.push(id+k);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);
  g.computeVertexNormals();return g;
}
function guardian(team){
  const B=new Batch(),glaze=team?'redGlaze':'blueGlaze',light=team?'glowR':'glowB';
  const ivory=team?'stone':'jade';
  const scaleTint=team?new T.Color(1.89,1.38,1.06):new T.Color(1.03,2.02,2.07);
  const ball=new T.SphereGeometry(1,18,12);
  const sweep=(key,path,r,transform=null,tint=0xffffff,n=13,taper=t=>1.18-1.15*t)=>
    B.add(key,tube(path,r,n,7,taper),transform,tint);
  B.add(glaze,tube(profile,.655,115,14,t=>radius(t)/.71),null,0x7992a1);
  B.add(glaze,scales(),null,scaleTint);
  // Gold lateral lines with a fine luminous seam immediately below.
  for(const side of [-1,1]){
    for(const [a,key,r] of [[1.79,'gold',.069],[2.03,light,.032],[2.8,'gold',.036]]){
      const points=Array.from({length:74},(_,i)=>{
        const t=i/73;
        return frame(t)(side*a,radius(t)*1.065).toArray();
      });
      sweep(key,points,r,null,golden,99,t=>1-.72*t);
    }
  }
  for(let j=0;j<36;j++){
    const t=.016+j*.026,r=radius(t);
    const sail=[[0,.95],[.009,1.47],[.026,1.88],[.044,2.21]].map(([d,h])=>
      frame(Math.min(.999,t+d))(.1*Math.sin(j),r*h).toArray());
    sweep(j%3===0?'gold':ivory,sail,.173*r/.71,null,pearl,8);
    const ridge=frame(t);
    B.add('gold',ball,place(...ridge(0,r*1.02).toArray(),0,[.155*r,.17*r,.155*r]),golden);
  }
  const head=place(...profile[0],.59,1.04,.148,-.072);
  const local=(...a)=>mul(head,place(...a));
  const dome=(key,x,y,z,w,h,d,c,rx=0,rz=0)=>B.add(key,ball,local(x,y,z,0,[w,h,d],rx,rz),c);
  // Skull, long bridge of the nose and underbite with a dark mouth recess.
  dome(glaze,0,.06,0,.805,.71,.97,scaleTint);
  dome(ivory,0,-.36,.78,.53,.256,.97,pearl,.016);
  dome(glaze,0,-.227,.89,.55,.123,.99,0x25131e,-.051);
  dome(glaze,0,.038,.85,.59,.301,.931,scaleTint);
  dome('gold',0,.13,1.52,.447,.195,.363,golden);
  dome(ivory,0,.21,1.34,.39,.139,.48,pearl);
  for(const sign of [-1,1]){
    const line=(key,pts,r,c=golden,n=12,taper)=>sweep(key,pts.map(([x,y,z])=>[x*sign,y,z]),r,head,c,n,taper);
    dome('gold',.19*sign,.31,1.598,.151,.081,.173,golden);
    dome(glaze,.19*sign,.38,1.637,.082,.036,.11,0x291223);
    for(let j=0;j<4;j++){
      const q=j*.115;
      line('gold',[[.33+q,.513,.27],[.451+q,.45,.113],[.496+q,.345,-.19],[.419+q,.21,-.43]],.033);
      line(ivory,[[.496,-.016-q*.4,.64],[.703,-.128-q,.23],[.854,-.13-q,-.056]],.04,pearl);
    }
    // Soft almond eyes within a black socket and a descending brow.
    dome(glaze,.583*sign,.174,.53,.238,.192,.286,0x22172d,0,.38*sign);
    dome('glowG',.646*sign,.166,.61,.186,.109,.209,pearl,0,.48*sign);
    dome(glaze,.768*sign,.17,.741,.029,.097,.033,0x130c0c);
    line('gold',[[.31,.26,.99],[.55,.38,.71],[.79,.52,.39],[1.15,.6,.14],[1.42,.88,.04]],.156);
    line(ivory,[[.48,-.04,.8],[.78,-.068,.48],[1.02,.025,.31],[1.38,.22,.11]],.085,pearl);
    // Stag horns with distinct branch tips, swept ears and flame-shaped mane.
    line('gold',[[.45,.38,-.27],[.62,.91,-.71],[.82,1.17,-1.43],[1.04,1.76,-1.81],[1.35,1.97,-2.31]],.195);
    line('gold',[[.69,1.02,-1.1],[.93,1.32,-.94],[1.08,1.79,-.94]],.103);
    line('gold',[[.88,1.29,-1.54],[.78,1.54,-1.87],[.714,1.93,-2.03]],.078);
    line(glaze,[[.55,.21,-.18],[1.04,.43,-.44],[1.42,.65,-.91]],.238,scaleTint);
    for(let j=0;j<7;j++){
      const y=.38-.158*j;
      const tips=[[.61,y,.13],[.96,y-.03,-.35],[1.24,y+.16-.035*j,-.81],[1.42+.13*Math.sin(j*2),y+.54-.153*j,-1.72+j*.098]];
      const strand=tips.map(([x,y,z])=>[x+.053,y+.072,z+.105]);
      line(j%3===1?light:'gold',strand,.032,golden);
      line(j%3===1?'gold':ivory,tips,.194,pearl);
    }
    line(ivory,[[.41,-.12,1.38],[.446,-.32,1.385],[.41,-.461,1.46]],.084,pearl);
    line('gold',[[.51,.03,1.38],[.78,.076,1.59],[1.24,-.14,1.74],[1.8,-.53,1.43],[2.26,-.49,.92],[2.51,.12,.55],[2.32,.51,.83]],.049,golden,27);
    line(ivory,[[.27,-.51,1.31],[.38,-.8,1.4],[.37,-1.18,1.27],[.18,-1.38,.93]],.132,pearl);
  }
  for(let k=-1;k<=1;k++){
    sweep(k===0?'gold':ivory,[[.19*k,.52,.63],[.33*k,.77,.04],[.37*k,.86,-.43],[.4*k,1.26,-.99]],.163,head,pearl);
  }
  for(let i=0;i<5;i++){
    const z=.48+i*.17;
    sweep('gold',[[-.33,.295,z],[0,.386,z+.09],[.33,.295,z]],.036,head,golden,7,t=>1.-Math.abs(.5-t));
  }
  dome(light,0,.608,.54,.149,.208,.14,pearl,.59);
  const orb=local(0,-.88,2.23);
  B.add(light,ball,mul(orb,place(0,0,0,0,.3)));
  B.add('gold',new T.TorusGeometry(.4,.023,6,40),mul(orb,place(0,0,0,0,1,1.27)),golden);
  aureole(B,orb,light,2.28);
  const obj=B.build({fade:true});
  obj.rotation.y=team?Math.PI:0;
  return obj;
}

return {guardian};
})();
const {gates,stargates,throughGate} = (() => {
/** Two moon gates face inwards. Keep their visual and crossing planes
 * together so a change in the architecture also moves the trigger. */


const gates=[
  {kind:'palace',name:'西山月阙',team:0,x:-89.5,y:30.4,z:49,yaw:Math.PI/2},
  {kind:'palace',name:'北岭星门',team:1,x:53,y:31.9,z:-88.5,yaw:0}
];
const middle=4.41;
const vertexShader=/* glsl */`
  varying vec2 p;
  void main(){
    p=uv*2.-1.;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const fragmentShader=/* glsl */`
  varying vec2 p;
  uniform float time;
  uniform sampler2D mist;
  uniform vec3 hue;
  float wind(vec2 u){
    vec3 f=texture2D(mist,u).rgb;
    return .5*f.r+.33*f.g+.17*f.b;
  }
  float ring(float r,float x){return 1./(1.+90000.*(r-x)*(r-x));}
  void main(){
    float r=length(p);
    float a=atan(p.y,p.x+.0001);
    float b=a+r*3.-time*.44;
    vec2 rot=vec2(sin(b),cos(b))*r;
    float n=wind(rot*.8+vec2(time*.034,0.));
    float streak=wind(rot*1.45+n*.25-time*.014);
    float v=sin(a*5.+r*23.+n*12.-time*1.8);
    float cloud=smoothstep(.20,.94,n*.45+streak*.65+.15*v);
    vec3 aura=hue*(.17+cloud*(.63+1.6*r*r))*smoothstep(.04,.92,r);
    vec3 gold=vec3(2.,1.22,.44);
    float orbit=cos(12.*a+time*.96),sun=abs(cos(6.*a-time*.49));
    float filigree=ring(r,.92)+ring(r,.76+.087*orbit)+ring(r,.63+.15*sun);
    float ticks=step(.953,cos(96.*a+time*7.68))*smoothstep(.79,.818,r)*(1.-smoothstep(.86,.872,r));
    float star=pow(max(0.,orbit),28.)*exp(-abs(r-.846)*48.);
    vec3 col=aura+gold*(.66*filigree+.69*ticks+star*3.);
    col+=hue*(.053/max(.02,1.017-r));
    gl_FragColor=vec4(col*smoothstep(1.7,6.8,1./gl_FragCoord.w),1.);
  }`;
function stargates(noise){
  const root=new T.Group();
  const geometry=new T.CircleGeometry(3.54,96);
  for(const g of gates){
    const mat=new T.ShaderMaterial({
      uniforms:{time:shared.time,mist:{value:noise},hue:{value:new T.Color(g.team?0xff4d86:0x41edff)}},
      vertexShader,fragmentShader,transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,side:T.DoubleSide
    });
    mat.forceSinglePass=true;
    const orb=new T.Mesh(geometry,mat);
    orb.rotation.y=g.yaw;
    orb.position.set(g.x,g.y+middle,g.z);
    orb.renderOrder=3;
    root.add(orb);
  }
  return root;
}

// Only crossing the circular opening from the front leads to the other
// court. Test the segment at the plane so sprinting can't skip the opening.
function throughGate(previous,p){
  for(const g of gates){
    const axis=g.team?'z':'x',other=g.team?'x':'z';
    if(previous[axis]<=g[axis] || p[axis]>g[axis])continue;
    const t=(previous[axis]-g[axis])/(previous[axis]-p[axis]);
    const d=T.MathUtils.lerp(previous[other],p[other],t)-g[other];
    const h=T.MathUtils.lerp(previous.y,p.y,t)-g.y-middle;
    if(d*d+h*h>3.47*3.47)continue;
    const exit=gates[1-g.team];
    p.set(exit.x,exit.y+middle+h,exit.z);
    p[other]+=1.8;
    p[axis]+=d;
    return exit;
  }
}

return {gates,stargates,throughGate};
})();
const {citadel} = (() => {
/** High cliff courts and river observatories. All foundations are outside
 * the simulation. Decks, corridors and moon gates remain open to the camera.
 * There is one spatial batch per site, no update loop or extra lights. */






const PI=Math.PI, tau=2*Math.PI, sides=[-1,1];
const shadow=0x4c555b, ink=0x7f9399, ivory=new T.Color(1.5,1.31,1.07);
const sienna=0xe3a579, umber=0x8e6d61;
const block=new T.BoxGeometry(1,1,1);
const screen=new T.PlaneGeometry(1,1);
const quarter=new T.TorusGeometry(.83,.045,4,18,PI);

// A single minified texture for the close-set, backlit timber lattice. The
// broad rails and the projecting window sills are modelled separately.
function casement(){
  const c=document.createElement('canvas'); c.width=384; c.height=512;
  const ctx=c.getContext('2d');
  const light=ctx.createRadialGradient(194,314,10,192,272,302);
  for(const [t,k] of [[0,'#ffe7af'],[.45,'#eb9d51'],[.83,'#8c3b1c'],[1,'#431a19']]) light.addColorStop(t,k);
  ctx.fillStyle=light; ctx.fillRect(0,0,384,512);
  ctx.strokeStyle='#341515'; ctx.fillStyle='#321313'; ctx.lineWidth=9;
  for(let i=0;i<=384;i+=48)ctx.fillRect(i-4,0,8,512);
  for(const y of [0,37,98,412,475,512])ctx.fillRect(0,y-6,384,12);
  ctx.lineWidth=6;
  for(let x=24;x<384;x+=48) for(const y of [68,444]){
    ctx.save(); ctx.translate(x,y); ctx.rotate(PI/4); ctx.strokeRect(-16,-16,32,32); ctx.restore();
  }
  ctx.translate(192,256); ctx.fillStyle='#fabe75'; ctx.lineWidth=10;
  ctx.beginPath();ctx.arc(0,0,108,0,tau);ctx.fill();ctx.stroke();
  for(let i=0;i<8;i++){
    ctx.rotate(PI/4); ctx.lineWidth=6;
    ctx.beginPath();ctx.moveTo(0,-102);ctx.lineTo(-26,-61);ctx.lineTo(0,-19);ctx.lineTo(26,-61);ctx.closePath();ctx.stroke();
  }
  const texture=new T.CanvasTexture(c);
  texture.anisotropy=4; texture.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({map:texture,emissiveMap:texture,emissive:0xffddbb,
    color:0x806644,emissiveIntensity:1.08,roughness:.49,side:T.DoubleSide});
}

function precinct(root,windowMat,site){
  const {x,z,y,yaw,team,kind}=site;
  const red=team===1, tile=team==null?'roofG':red?'roofR':'roofB';
  const enamel=red?'redGlaze':'blueGlaze';
  const glow=team==null?'glowG':red?'glowR':'glowB';
  const batch=new Batch(), panes=[];
  const base=place(x,y,z,yaw), global=new T.Vector3();
  const solid=(key,x,y,z,w,h,d,tint,ry=0,rz=0,rx=0)=>
    batch.add(key,block,place(x,y,z,ry,[w,h,d],rx,rz),tint);
  function disc(key,x,y,z,r,w,tint,n=48){
    batch.add(key,new T.TorusGeometry(r,w,6,n),place(x,y,z),tint);
  }
  function drum(key,x,y,z,b,t,h,tint,n=8){
    batch.add(key,prism(n,b,t,h),place(x,y,z),tint);
  }
  function foundation(u,v,w,d,top=0){
    // Staggered buttresses are seated below the local terrain at each foot.
    // A single giant ground slab would hang clear of the steep riverbanks.
    let lo=0;
    for(const a of sides) for(const b of sides){
      global.set(u+a*w*.5,0,v+b*d*.5).applyMatrix4(base);
      lo=Math.min(lo,groundY(global.x,global.z)-y-1.25);
    }
    const h=top-lo, width=w*.93;
    if(h>6 && kind==='palace'){
      const wall=v+d*.435;
      // Recesses beneath the terrace break up the long masonry silhouette.
      // The rear remains buried against the slope.
      const skew=top-4.72;
      solid('stone',u,top-3.056,wall+.036,w*.588,3.4,.12,ink);
      const stoneArch=new T.TorusGeometry(1.85,.217,5,18,PI);
      batch.add('stone',stoneArch,place(u,skew,wall+.16),ivory);
      for(const s of sides) {
        solid('stone',u+s*1.85,skew-1.171,wall+.15,.39,2.34,.452,ivory);
        solid('gold',u+s*1.85,skew-.04,wall+.154,.558,.13,.581,umber);
      }
      solid('stone',u,skew-2.347,wall+.05,w*.85,.236,.48,shadow);
      solid(enamel,u,top-2.25,wall+.123,.992,.992,.128,0xf4edd1,0,PI/4);
      solid('gold',u,top-2.25,wall+.193,.57,.57,.139,sienna,0,PI/4);
      solid(glow,u,top-2.25,wall+.273,.273,.273,.114,0xffffff,0,PI/4);
    }
    solid('block',u,lo+h*.5,v,width,h,d*.87,0xb6ab90);
    for(const side of sides){
      solid('stone',u+side*w*.435,lo+h*.5,v+d*.372,.13*w,h,d*.18,ink);
      solid('stone',u+side*w*.435,top-1.46,v+d*.372,.158*w,.3,d*.207,ivory);
    }
    solid('stone',u,top-.73,v,w*.97,.81,d*.94,ink);
    solid('stone',u,top-.359,v,w*.986,.19,d*.975,shadow);
    solid('gold',u,top-.285,v,w*.99,.08,d*.979,umber);
    solid('stone',u,top-.127,v,w,.255,d,ivory);
  }
  function pillar(u,v,h=4.3,r=.233,floor=0){
    drum('stone',u,floor+.18,v,r*1.76,r*1.54,.36,ivory);
    drum('gold',u,floor+.38,v,r*1.37,r*1.49,.1,sienna);
    drum('lacquer',u,floor+h*.5+.12,v,r*.86,r,h-.24,0xfde6ce,10);
    for(const a of [.61,h-.69]) drum('gold',u,floor+a,v,r*1.07,r*1.07,.086);
    solid(enamel,u,floor+h-.21,v,r*2.9,.42,r*2.9);
  }
  function lamp(u,h,v,s=1){
    const top=place(u,h,v,0,s), at=(a,b,c)=>mul(top,place(a,b,c));
    batch.add('gold',prism(5,.023,.021,.51),at(0,-.248,0));
    batch.add('gold',lathe([[.38,-.64],[.375,-.56],[.112,-.49],[.06,-.42]],8),top);
    shade(batch,'glowG',lathe([[.235,-1.42],[.393,-1.25],[.41,-1],[.391,-.78],[.272,-.59]],12),top,12);
    batch.add('gold',prism(8,.154,.345,.161),at(0,-1.435,0));
    batch.add('lacquer',prism(5,.111,.044,.46),at(0,-1.714,0));
    for(const side of sides) batch.add('gold',prism(4,.025,.024,.67),at(.3*side,-1,.218));
    aureole(batch,mul(top,place(0,-1,.13,-yaw)), 'glowG',3.6);
  }
  function windows(u,h,v,w,count,high,face=1){
    const step=w/count;
    for(let i=0;i<count;i++){
      const c=u+(i-(count-1)*.5)*step;
      panes.push(screen.clone().applyMatrix4(place(c,h,v,face===1?0:PI,[step-.095,high,1])));
    }
    for(let i=0;i<=count;i++) solid('lacquer',u-w*.5+i*step,h,v,.151,high+.18,.243);
    for(const d of sides) solid('lacquer',u,h+d*high*.5,v,w+.26,.159,.289);
    solid('gold',u,h-high*.5-.104,v,w+.33,.062,.335);
  }
  function rail(u,v,len,h=0,ry=0){
    const n=Math.ceil(len/2.6);
    const at=(a,b,w,y,d)=>place(u+a*Math.cos(ry),h+b,v-a*Math.sin(ry),ry,[w,y,d]);
    for(let i=0;i<=n;i++) {
      const x=len*(i/n-.5);
      batch.add('stone',block,at(x,.52,.247,1.04,.247),ivory);
      batch.add('gold',block,at(x,1.03,.307,.105,.307));
    }
    batch.add('stone',block,at(0,.233,len,.16,.154),ink);
    batch.add('stone',block,at(0,.869,len,.158,.189),ivory);
    for(let i=0;i<n;i++) {
      const a=len*((i+.5)/n-.5);
      const m=at(a,.555,1,1,1);
      for(const [key,k,thick] of [[enamel,.42,.117],['gold',.308,.132],[enamel,.248,.143],['gold',.092,.159]])
        batch.add(key,block,mul(m,place(0,0,0,0,[k,k,thick],0,PI/4)));
      for(const s of sides){
        const x=len/n*.308*s;
        batch.add('gold',block,mul(m,place(x,0,0,0,[.064,.55,.091])));
        for(const d of sides)
          batch.add(enamel,block,mul(m,place(x*.689,d*.116,0,0,[.068,.387,.086],0,-d*s*.729)));
      }
    }
  }
  function crown(u,h,v,w,d,rise,up,ridge=.47){
    const support=place(u,h,v);
    roof(batch,support,w,d,rise,{key:tile,up,ridge});
    for(const sign of sides){
      const cx=u+sign*ridge*w*.5;
      const crest=[[cx-sign*.88,h+rise+.032,v],[cx,h+rise+.16,v],
        [cx+sign*.54,h+rise+.83,v],[cx+sign*.172,h+rise+1.14,v],[cx-sign*.02,h+rise+.735,v]];
      batch.add('gold',tube(crest,.119,10,6,t=>1.27-t),null,sienna);
      for(const face of sides){
        const rim=[];
        for(let j=0;j<=10;j++){
          const a=j/10, b=Math.pow(a,5)*up;
          rim.push([u+sign*w*.5*a*(1+.05*b),h+b,v+face*(d*.5+.20*b)]);
        }
        batch.add('gold',tube(rim,.058,13,4));
        batch.add(enamel,tube(rim.map(([x,y,z])=>[x,y-.105,z-face*.06]),.115,13,5));
      }
    }
    solid('lacquer',u,h-.14,v,w*.895,.26,d*.828,umber);
    solid('gold',u,h-.29,v,w*.869,.066,d*.816,sienna);
    // A painted frieze follows the eave line, with individual exposed
    // timber tails and a coffered ceiling underneath the canopy.
    for(const face of sides){
      const z=v+face*d*.418;
      solid(enamel,u,h-.191,z,w*.907,.236,.163);
      solid('gold',u,h-.285,z,w*.909,.042,.199);
      const count=Math.ceil(w*.71);
      for(let i=0;i<count;i++){
        const x=u+((i+.5)/count-.5)*w*.908;
        solid('lacquer',x,h-.188,z,.166,.139,d*.134,0xffcdbe);
        solid('gold',x,h-.188,z+d*.069*face,.102,.089,.029);
      }
    }
  }

  function moonGate(){
    const h=4.41;
    // An open astronomical dial, carried between two piers. Keep all
    // spokes outside the clear aperture so it also works as a picture frame.
    disc(enamel,0,h,0,3.96,.464,0xfcf4d2,72);
    disc('gold',0,h,.279,4.261,.092);
    disc('gold',0,h,.317,3.695,.119);
    disc(glow,0,h,.026,3.52,.039);
    disc('gold',0,h,-.337,3.675,.058);
    disc('gold',0,h,-.337,4.224,.078);
    disc(glow,0,h,-.14,3.532,.032);
    for(let i=0;i<16;i++) {
      const a=tau*(i+.5)/16, rotation=place(0,h,0,0,1,0,a);
      const tile=(w,length,z)=>mul(rotation,place(0,3.979,z,0,[w,length,.049],0,PI/4));
      batch.add('gold',block,tile(.348,.348,-.475),sienna);
      batch.add(glow,block,tile(.194,.194,-.505));
      for(const s of sides){
        batch.add('gold',block,mul(rotation,place(s*.474,3.934,-.461,0,[.513,.048,.065],0,-s*.122)));
      }
    }
    for(let j=0;j<32;j++){
      const theta=tau*j/32,m=place(0,h,0,0,1,0,theta);
      const point=(w,d,y=3.97,z=.462,angle=0)=>mul(m,place(0,y,z,0,[w,d,.069],0,angle));
      if(j%4){
        batch.add('gold',block,point(.048,j%2?.205:.367),sienna);
      }else{
        batch.add('gold',block,point(.413,.413,3.97,.47,PI/4));
        batch.add(glow,block,point(.239,.239,3.97,.52,PI/4));
      }
    }
    for(const s of sides){
      const u=s*4.92;
      pillar(u,.38,8.8,.341); pillar(u,-1.94,8.78,.342);
      solid('gold',u,2.12,.38,1.015,.136,.969);
      solid(enamel,u,4.211,.35,.69,3.73,.768);
      solid('gold',u,6.23,.38,1.01,.145,.915);
      bracket(batch,place(u,8.82,1,0,1.42),tile,'glowG',false);
      const curves=[
        [[4.89,.64],[3.5,1.29],[2.47,2.38],[2.71,2.99],[3.25,2.73],[3.07,2.42]],
        [[4.91,7.81],[4.05,7.29],[3.37,6.35],[3.89,5.89],[4.19,6.34],[3.93,6.44]]
      ];
      for(const arc of curves) {
        const pts=arc.map(([x,y])=>[x*s,y,.17]);
        batch.add(enamel,tube(pts,.169,14,6,t=>1.28-t));
        batch.add('gold',tube(pts.map(([x,y])=>[x,y,.31]),.056,14,5,t=>1.28-t));
      }
      lamp(s*5.68,8.71,2.04,1.29);
    }
    // Stacked upper hall with projecting balconies and carved screens.
    solid('lacquer',0,8.89,0,12.32,.45,5.23);
    solid('gold',0,8.677,0,12.41,.078,5.29);
    crown(0,9.18,0,15.4,7.6,1.44,.94);
    for(const face of sides){
      solid(enamel,0,8.539,2.421*face,11.993,.176,.171);
      solid('gold',0,8.451,2.421*face,12.037,.042,.183);
      for(let i=-5;i<=5;i++){
        const x=i*1.053;
        solid('gold',x,8.537,2.505*face,.181,.181,.086,0xffffff,0,PI/4);
        if(face===1)solid('lacquer',x,8.574,0,.195,.135,5.14);
      }
    }
    for(const side of sides) {
      windows(0,11,2.31*side,9.7,6,2.12,side);
      solid(enamel,0,9.75,2.31*side,9.84,.69,.23);
      for(const d of sides){
        const x=5.032*d;
        pillar(x,side*2.473,3.51,.198,9.11);
        bracket(batch,place(x,12.62,side*2.61,side<0?PI:0,1.07),tile,'glowG',false);
      }
    }
    crown(0,12.63,0,13.02,7.08,2.45,.86,.49);
    for(const s of sides){
      lamp(s*5.443,12.63,3.015,.853);
      batch.add('gold',quarter,place(s*2.2,14.961,0,0,.768));
    }
    drum('gold',0,15.29,0,.638,.383,.56);
    drum(enamel,0,15.74,0,.369,.387,.42);
    batch.add(glow,new T.OctahedronGeometry(.422),place(0,16.268,0,0,[1,1.41,1]));
    drum('gold',0,16.982,0,.142,.01,.83);
    aureole(batch,place(0,16.28,0,-yaw),glow,4.89);
  }

  function gallery(side){
    const u=side*10.92;
    // Both ends of the gallery are open, with a clear central aisle.
    for(const front of sides) {
      for(let j=0;j<4;j++){
        const x=side*(5.56+j*3.62);
        pillar(x,front*1.64,4.69,.235);
        bracket(batch,place(x,4.68,front*1.66,front===1?0:PI,.9),tile,'glowG',false);
        if(front===1)lamp(x,4.43,2.27,.91);
      }
      solid('lacquer',u,4.311,front*1.64,11.36,.306,.35);
      solid('gold',u,4.113,front*1.64,11.35,.09,.31);
    }
    for(let j=0;j<3;j++){
      const x=side*(7.37+j*3.62);
      if(j!==1){
        windows(x,2.031,-1.846,3.432,2,2.523);
        solid('lacquer',x,.406,-1.84,3.6,.817,.36);
        solid(enamel,x,3.792,-1.84,3.632,.961,.34);
      }
      for(const s of sides)solid('gold',x+s*.783,3.92,1.697,1.105,.067,.139,sienna,0,s*.237);
    }
    crown(u,4.7,0,12.74,5.861,2.038,.824,.63);
    rail(u,3.125,10.97);
    rail(u,-3.165,10.97);
    // Gold pendants and brackets below the bluff, visible from the arena.
    for(let i=0;i<3;i++){
      const x=side*(7.32+i*3.65);
      solid('lacquer',x,-2.69,3.574,.475,3.755,.563,umber,0,0,.48);
      lamp(x,-.45,4.71,.928);
    }
  }
  function palace(){
    for(let j=-2;j<=2;j++) foundation(j*6.76,0,6.757,8.324);
    solid('gold',0,.021,3.723,33.358,.023,.087,sienna);
    for(const s of sides){
      solid(enamel,0,.014,s*1.234,33.26,.022,.239);
      gallery(s);
    }
    moonGate();
    // Two concentric threshold bands remain flush with the paving.
    for(const r of [2.263,2.678])
      batch.add('gold',new T.TorusGeometry(r,.042,4,48).rotateX(PI/2),place(0,.015,0));
    for(let j=0;j<8;j++) {
      const a=j*PI/4;
      solid(enamel,Math.cos(a)*2.47,.023,Math.sin(a)*2.47,.223,.029,.223,0xf7c679,PI/4-a);
    }
  }


  // Bell pavilions run in pairs at the ends of the river bridge. The
  // solitary hill belvedere carries a much larger ceremonial bronze bell.
  function caisson(u,h,r,large){
    // Eight radiating red roof beams, crossed lintels, inset gold stars.
    drum(enamel,u,h-.112,0,r*.61,r*.68,.168);
    drum('gold',u,h-.198,0,r*.559,r*.561,.048);
    drum('lacquer',u,h-.216,0,r*.49,r*.524,.062);
    for(let j=0;j<8;j++){
      const a=j*PI/4;
      const radial=(angle,radius,dy,key,w,b,d,tint=0xffffff,twist=0)=>
        solid(key,u+Math.sin(angle)*radius,h+dy,Math.cos(angle)*radius,w,b,d,tint,angle,twist);
      radial(a,r*.92,-.251,enamel,r*.79,.28,.213);
      radial(a,r*.92,-.415,'gold',r*.79,.053,.244);
      radial(a,r*.73,-.169,'lacquer',.154,.176,r*.85);
      radial(a,r*.77,-.258,'gold',.045,.044,r*.72);
      radial(a,r*.931,-.318,'gold',.305,.305,.271,0xffffff,.785);
      radial(a,r*.94,-.318,'glowG',.163,.163,.273,0xffffff,.785);
      for(const s of sides){
        radial(a+s*.249,r*.955,-.506,'lacquer',r*.298,.157,.214,0xe8b497,-s*.523);
      }
      const c=a+PI/8;
      radial(c,r*.79,-.222,'lacquer',.255,.231,r*.81);
      radial(c,r*.688,-.337,'gold',.089,.04,r*.567);
      if(large)radial(c,r*.543,-.24,'gold',.176,.095,.18);
    }
  }
  function belvedere(u,high,large=false){
    const r=large?4.51:3.13;
    const h=large?6.77:4.86;
    const size=large?9.73:7.2;
    foundation(u,0,size,size,high);
    const n=8;
    for(let j=0;j<n;j++){
      const angle=(j+.5)*tau/n;
      const x=u+Math.cos(angle)*r, z=Math.sin(angle)*r;
      pillar(x,z,h+.01,large?.24:.173,high);
      if(large||j%2===0){
        // Suspend the silk shade beyond the pillar so the paper and
        // tassels remain visible from both sides of the gallery.
        const reach=large?.815:.57;
        const dx=Math.cos(angle)*reach,dz=Math.sin(angle)*reach;
        solid('lacquer',x+dx*.5,high+h-.372,z+dz*.5,.145,.176,reach+.32,0xffffff,PI/2-angle);
        lamp(x+dx,high+h-.318,z+dz,large?1.21:.81);
      }
      if(j%2===1)rail(u+Math.cos(angle+PI/8)*r*.942,Math.sin(angle+PI/8)*r*.942,
        .712*r,high,PI/2-angle-PI/8);
    }
    const above=high+h, at=(...a)=>place(u,above,0,...a);
    caisson(u,above,r,large);
    octRoof(batch,at(),r*1.356,large?2.338:1.768,{key:tile,n,top:large?1.83:.32,up:large?.812:.61,carved:true});
    if(large){
      drum('lacquer',u,above+2.301,0,1.811,1.79,1.701);
      drum('gold',u,above+2.75,0,1.837,1.872,.102);
      octRoof(batch,place(u,above+3.021,0),3.328,1.92,{key:tile,n,up:.62,carved:true});
    }
    const finial=above+(large?4.85:1.742);
    batch.add('gold',lathe([[.49,0],[.42,.231],[.15,.292],[.231,.55],[.12,.76],[0,1.5]],8),place(u,finial,0));
    aureole(batch,place(u,finial+.35,0,-yaw),'glowG',2.03);
    for(const radius of [r*.636,r*.773]){
      batch.add('gold',new T.TorusGeometry(radius,.039,4,32).rotateX(PI/2),place(u,high+.004,0),sienna);
    }
    for(let j=0;j<16;j++){
      const a=tau*j/16, l=r*.709;
      solid(j%2?'gold':enamel,u+Math.cos(a)*l,high+.018,Math.sin(a)*l,.225,.031,.225,0xffffff,PI/4-a);
    }
    if(!large)return;

    // Flared bronze skirt with raised bosses, suspension ring and amber core.
    const bell=high+1.96;
    batch.add('bronze',lathe([[1.34,.09],[1.54,0],[1.581,.189],[1.392,.329],
      [1.123,2.28],[.95,2.47],[.63,2.74],[0,2.82]],24),place(u,bell,0));
    batch.add('gold',new T.TorusGeometry(.496,.121,6,24),place(u,bell+3.052,0));
    solid('lacquer',u,bell+3.494,0,.29,.29,7.56);
    for(const s of sides){
      const z=3.37*s;
      const bottom=bell+3.494;
      solid('lacquer',u,(bottom+above)*.5,z,.235,above-bottom,.242);
      for(const y of [bottom,bottom+.275,above-.449])
        solid('gold',u,y,z,.375,.059,.354);
      solid(enamel,u,bottom,z,.368,.358,.419,0xffffff,0,.785);
      solid('gold',u,bottom,z,.24,.24,.446,0xffffff,0,.785);
    }
    drum('glowG',u,bell-.126,0,.237,.46,.56);
    aureole(batch,place(u,bell-.18,0,-yaw),'glowG',3.88);
    for(const [offset,width] of [[.206,1.556],[.484,1.379],[1.91,1.188],[2.197,1.148]]){
      batch.add('gold',new T.TorusGeometry(width,.048,5,24).rotateX(PI/2),place(u,bell+offset,0),sienna);
    }
    for(let i=0;i<18;i++) {
      const a=tau*i/18;
      for(let j=0;j<3;j++){
        const q=1.342-j*.062;
        batch.add('gold',new T.OctahedronGeometry(j===1?.134:.096),place(u+Math.cos(a)*q,bell+.739+j*.44,Math.sin(a)*q),sienna);
      }
    }
  }

  function viaduct(){
    const span=9.35,n=16;
    const tread=t=>[span*t,-2.225*t*t];
    for(let i=0;i<n;i++){
      const [x0,y0]=tread(i*2/n-1), [x1,y1]=tread((i+1)*2/n-1);
      const w=Math.hypot(x1-x0,y1-y0),x=(x0+x1)*.5, yy=(y0+y1)*.5;
      const slope=Math.atan2(y1-y0,x1-x0);
      solid('lacquer',x,yy-.318,0,w+.08,.533,3.516,umber,0,slope);
      solid('stone',x,yy-.071,0,w-.012,.182,3.221,ivory,0,slope);
      for(const side of sides){
        const z=side*1.696;
        solid(enamel,x,yy+.029,1.306*side,w+.012,.028,.192,0xffffff,0,slope);
        solid('gold',x,yy+.041,1.306*side,w+.01,.035,.036,0xffffff,0,slope);
        solid('gold',x,yy-.105,z,w+.074,.081,.132,sienna,0,slope);
        solid('lacquer',x,yy+.973,z,w+.065,.162,.172,0xffffff,0,slope);
        solid(enamel,x,yy+.265,z,w+.043,.182,.117,0xffffff,0,slope);
        solid('gold',x,yy+.601,z,.418,.418,.106,0xffffff,0,.785);
        solid(enamel,x,yy+.601,z,.303,.303,.141,0xffffff,0,.785);
        solid('glowG',x,yy+.601,z,.106,.106,.158,0xffffff,0,.785);
        for(const e of sides)
          solid('gold',x+e*.336,yy+.595+e*.336*Math.tan(slope),z,.048,.651,.076,0xffffff,0,slope);
        solid('lacquer',x0,y0+.334,z,.175,1.696,.227);
        drum('gold',x0,y0+1.219,z,.148,.044,.21);
        if(i%3===2)lamp(x0,y0-.425,z,.946);
      }
    }
    for(const side of sides){
      const ribs=[];
      for(let i=0;i<=10;i++){
        const t=i/5-1;
        ribs.push([t*span,-1.11-3.624*t*t,1.447*side]);
      }
      batch.add(enamel,tube(ribs,.38,16,6));
      batch.add('gold',tube(ribs.map(([x,y,z])=>[x,y,z+side*.334]),.078,16,4));
      // Water-facing medallions below the crown of the arch.
      const face=side*1.832;
      disc('gold',0,-1.16,face,.414,.061,sienna,16);
      solid(enamel,0,-1.16,face,.553,.553,.069,0xffffff,0,.785);
      solid('gold',0,-1.16,face,.317,.317,.109,sienna,0,.785);
      for(const t of [-.9,-.75,-.54,-.31,.31,.54,.75,.9]){
        const depth=1.08+1.39*t*t;
        solid('lacquer',t*span,-depth*.5-t*t*2.21,side*1.46,.236,depth,.366);
      }
      belvedere(12.927*side,-2.22);
    }
  }

  if(kind==='palace')palace();
  else if(kind==='bridge')viaduct();
  else belvedere(0,0,true);
  const group=batch.build();
  if(panes.length){
    const mesh=new T.Mesh(U.mergeGeometries(panes,false),windowMat);
    mesh.receiveShadow=true; group.add(mesh);
  }
  group.name=site.name;
  group.position.set(x,y,z);group.rotation.y=yaw;
  group.updateMatrix(); group.matrixAutoUpdate=false;
  root.add(group);
}

function citadel(){
  const root=new T.Group();
  root.name='citadel';
  const windows=casement();
  const sites=[
    {kind:'bridge', name:'听澜桥',x:74.3,z:73.4,y:10.91,yaw:PI/4},
    {kind:'bell', name:'南林钟台',x:-29,z:88.5,y:15.6,yaw:PI},
    ...gates
  ];
  for(const site of sites) precinct(root,windows,site);
  return root;
}


return {citadel};
})();
await AS.loadAssets(base, (k) => __cglReport(0.04 + k * 0.20, '灵材传输中'));
await __cglStage(0.26, '灵材已至 · 地势勘定');
// —— 场景装配（精简自 world.js：地形/水系/植被/宫阙/祭坛/浮岛/静态塔）——
const root = new T.Group(); root.name = 'canglan';
// 苍澜局部坐标 ↔ 世界坐标：世界 = origin + 局部 × scale（game.js 传入）
const CGL_O = opts.origin || [0, 0, 0], CGL_S = opts.scale || 1;
shared.cglO.value.set(CGL_O[0], CGL_O[1], CGL_O[2]);
shared.cglS.value = CGL_S;
// 原版「峡谷晨曦」主题光照参数（地形/水面/灯彩/植被同源）
shared.sunDir.value.set(-0.55, 0.95, 0.42).normalize();
shared.sunCol.value.set(0xffedd2);
const atlas = groundAtlas();
for (const t of TOWERS) { const r = t.tier === 4 ? 5.5 : 2.4 * (1 + .08 * (t.tier - 1)); atlas.stamp(t.x, t.z, r + 1.65, .72, 0, (r - .2) / (r + 1.65)); }
const terrainMesh = buildTerrain(atlas);
terrainMesh.traverse((o) => { if (o.isMesh) o.renderOrder = 1; });
root.add(terrainMesh);
await __cglStage(0.39, '引水成河');
const noise0 = noiseTexture(256);
const water0 = new Water(noise0, atlas);
// 假天空立方体贴图（免渲染器捕获）：顶亮侧青，水面反射仍有着色
const skyFace = (r, g, b) => { const c = document.createElement('canvas'); c.width = c.height = 2; const g2 = c.getContext('2d'); g2.fillStyle = `rgb(${r},${g},${b})`; g2.fillRect(0, 0, 2, 2); return c; };
const cube = new T.CubeTexture([skyFace(158, 196, 238), skyFace(158, 196, 238), skyFace(238, 246, 255), skyFace(96, 126, 166), skyFace(158, 196, 238), skyFace(158, 196, 238)]);
cube.needsUpdate = true; cube.colorSpace = T.SRGBColorSpace;
water0.mat.uniforms.env.value = cube; water0.mat.uniforms.refl.value = 1;
root.add(water0.group);
await __cglStage(0.46, '草木花林生长');
const foliage = new Foliage(); foliage.build(atlas); root.add(foliage.group);
await __cglStage(0.56, '石灯与祭坛');
// —— 道具批处理（兵线石灯、基地环廊、龙潭祭坛、野区营地）——
const B = new Batch(36), R = new Rand(5), markers = [];
const light = (x, z) => { markers.push([x, z]); atlas.stamp(x, z, 1.1, .56, 0, .35); atlas.stamp(x, z, 3.2, .85, 3); };
// —— 全场景碰撞体收集（局部坐标：x/z/r/h，game.js 按 CGL 变换到世界并合并高度）——
const colliders = []; let colSeq = 0;
const col = (x, z, r, h, id) => { colliders.push({ x, z, r, h, id: id || ('c' + (colSeq++)) }); };
for (const c of (foliage.colliders || [])) col(c.x, c.z, c.r, c.h);
for (const lane of LANE_KEYS) { const L = LANE_LEN[lane].total;
  for (let s = 24; s < L - 24; s += 1.15) { const p = lanePoint(lane, s), q = lanePoint(lane, s + 0.4), l = Math.hypot(q.x - p.x, q.z - p.z) || 1, nx = (q.x - p.x) / l, nz = (q.z - p.z) / l;
    for (const sd of [1, -1]) { const o = LANE_HW[lane] - 0.15, x = p.x - nz * o * sd, z = p.z + nx * o * sd;
      if (walkSdf(x, z) < -1.4 || riverDist(x, z) < RIVER_HW || R.n() < 0.07 || pathDist(x, z) < 1) continue;
      const ry = Math.atan2(nx, nz), y = groundY(x, z), cc = R.pick([0xb4babc, 0xa8aeb1, 0xbcbfbb]);
      if (Math.round(s / 1.15) % 9 === 0) { B.add('stone', box(0.52, 0.8, 0.52, 0.07), place(x, y + 0.24, z, ry), 0xc6cccd); B.add('stone', prism(4, 0.4, 0.16, 0.2, Math.PI / 4), place(x, y + 0.73, z, ry), 0x9fa8ab); }
      else B.add('stone', box(0.4, 0.4, 1.16, 0.07), place(x, y + 0.08, z, ry + R.r(-0.02, 0.02), 1, 0, R.r(-0.03, 0.03)), cc); }
    const k = Math.round((s - 24) / 1.15);
    if (k % 13 === 6) for (const sd of [1, -1]) { const o = LANE_HW[lane] + 0.75, x = p.x - nz * o * sd, z = p.z + nx * o * sd;
      if (walkSdf(x, z) < 0.15 || riverDist(x, z) < RIVER_HW + 1) continue; light(x, z); lantern(B, place(x, groundY(x, z) + 0.1, z, 0, 1.15), 'glowG'); col(x, z, 0.95, 2.6); } } }
const banB = [], banR = [];
for (const [i, b] of BASES.entries()) { const gl = i ? 'glowR' : 'glowB';
  for (let k = 0; k < 36; k++) { const a = (k / 36) * 6.283, x = b.x + Math.cos(a) * 18.9, z = b.z + Math.sin(a) * 18.9;
    if (Math.max(Math.abs(x), Math.abs(z)) > HALF + 1) continue;
    const solid = walkSdf(b.x + Math.cos(a) * 20.2, b.z + Math.sin(a) * 20.2) > 0.4;
    if (!solid || Math.hypot(x - FOUNTAINS[i].x, z - FOUNTAINS[i].z) < 9.3) continue;
    let y = groundY(x, z);
    if (k % 3 === 0) { dragonColumn(B, place(x, y - 0.1, z, -a), 4.2, 0.36, gl, i ? 0xd9c0ac : 0xffffff);
      y = groundY(b.x + Math.cos(a + .087) * 18.95, b.z + Math.sin(a + .087) * 18.95);
      (i ? banR : banB).push([b.x + Math.cos(a + 0.087) * 18.8, y + 3.6, b.z + Math.sin(a + 0.087) * 18.8, Math.atan2(-Math.cos(a), -Math.sin(a))]);
      column(B, place(b.x + Math.cos(a + 0.087) * 18.95, y, b.z + Math.sin(a + 0.087) * 18.95), 4, 0.07, { key: 'gold', bands: false }); col(x, z, 0.95, 4.2); }
    else { railing(B, place(x, y, z, Math.PI / 2 - a), 3.1, 0.9); col(x, z, 1.65, 1.15); } }
  const f = FOUNTAINS[i];
  for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283 + 0.39, x = f.x + Math.cos(a) * 6.6, z = f.z + Math.sin(a) * 6.6, y = groundY(x, z);
    if (y > groundY(f.x, f.z) + .37) B.add('stone', prism(8, .91, .81, 1.65), place(x, y - .80, z, a), 0x4c626d);
    B.add(i ? 'crysR' : 'crysB', crystalGeo(0.3, 2 + (k % 2), 6), place(x, y + 0.14, z, a, 1, Math.sin(a) * 0.22, -Math.cos(a) * 0.22));
    atlas.stamp(x, z, 1.24, .68, 0, .51);
    B.add('stone', prism(8, .86, .74, .43), place(x, y + .10, z, a), 0x617982);
    B.add('gold', prism(8, .748, .728, .061), place(x, y + .32, z, a));
    B.add(i ? 'roofR' : 'roofB', prism(8, .63, .53, .21), place(x, y + .431, z, a));
    B.add('gold', prism(8, .545, .46, .084), place(x, y + .56, z, a));
    B.add(gl, prism(8, .423, .395, .065), place(x, y + .618, z, a)); col(x, z, 1.0, 1.5); } }
for (const [pi, p] of [DRAGON_PIT, OVERLORD_PIT].entries()) {
  for (const o of OBSTACLES) if (Math.hypot(o.x - p.x, o.z - p.z) < 12) dragonColumn(B, place(o.x, groundY(o.x, o.z) - 0.7, o.z, 0), pi ? 4.4 : 5, 0.5, pi ? 'glowG' : 'glowB', pi ? 0xc8bca4 : 0xeef4f2);
  for (let k = 0; k < 26; k++) { const a = (k / 26) * 6.283, x = p.x + Math.cos(a) * 8, z = p.z + Math.sin(a) * 8; B.add('sand', box(1.9, 0.5, 0.9, 0.08), place(x, -0.12, z, Math.PI / 2 - a), k % 3 ? 0xffffff : 0xd8e0d0); }
  for (let k = 0; k < 10; k++) { const a = R.r(0, 6.28), d = R.r(11.3, 13.5), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (walkSdf(x, z) < 0.5) continue; { const ch = R.r(1.4, 3); B.add(pi ? 'crysV' : 'crysB', crystalGeo(R.r(0.25, 0.55), ch, 6), place(x, groundY(x, z) - 0.3, z, a, 1, R.r(-0.3, 0.3), R.r(-0.3, 0.3))); col(x, z, 0.85, ch + 0.6); } }
  if (pi) for (let k = 0; k < 5; k++) { const a = R.r(0, 6.28), d = 12.6, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (walkSdf(x, z) < 0.6) continue; const h = R.r(1.5, 3.5); B.add('sand', lathe([[0, 0], [0.7, 0], [0.7, 0.3], [0.5, 0.4], [0.46, h], [0, h]], 12), place(x, groundY(x, z) - 0.2, z, 0, 1, R.r(-0.1, 0.1), R.r(-0.1, 0.1)), 0xb8c0a4); col(x, z, 1.0, h + 0.4); } }
for (const c of CAMPS) { if (c.epic || c.side === NEUTRAL) continue;
  const buff = c.type === 'azure' || c.type === 'ember', gl = c.type === 'azure' ? 'crysB' : c.type === 'ember' ? 'crysR' : c.type === 'bird' ? 'crysG' : null;
  for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.283 + R.r(-0.1, 0.1), d = c.r + 0.5, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (walkSdf(x, z) < 0.15) continue;
    const y = groundY(x, z); if (k % 2 === 0) { const h = R.r(1.4, 2.8); B.add('sand', box(0.75, h, 0.6, 0.1), place(x, y + h * 0.35, z, -a, 1, R.r(-0.12, 0.12), R.r(-0.12, 0.12)), 0xb4bea2);
      if (buff) B.add(gl === 'crysB' ? 'glowB' : 'glowR', box(0.1, h * 0.5, 0.64, 0.02), place(c.x + Math.cos(a) * (d - 0.03), y + h * 0.4, c.z + Math.sin(a) * (d - 0.03), -a)); col(x, z, 0.85, h + 0.3); }
    else if (gl) { const ch = R.r(0.7, 1.7); B.add(gl, crystalGeo(R.r(0.12, 0.3), ch, 6), place(x, y - 0.1, z, a, 1, R.r(-0.4, 0.4), R.r(-0.4, 0.4))); col(x, z, 0.62, ch + 0.3); } } }
for (const [x, z, r] of [[-8.6, -2.2, 0.6], [-2.2, -8.6, 0.6], [8.6, 2.2, 3.7], [2.2, 8.6, 3.7]]) { light(x, z); const y = groundY(x, z);
  B.add('stone', prism(8, 1.08, .98, .35), place(x, y + .06, z, r), 0x677989);
  B.add('gold', prism(8, 1, .98, .061), place(x, y + .221, z, r));
  lantern(B, place(x, y + .25, z, r, 1.45), 'glowG'); col(x, z, 1.05, 2.4); }
await __cglStage(0.66, '地标与门楼');
// —— 地标小品（SPOTS：守卫像/亭/神龛/塔/灵树/碑/残垣 + 基地门楼 + 喷泉纹饰）——
buildLandmarks(B);
{ const LMH = { guard: 6.6, pavilion: 6.6, shrine: 4.2, stupa: 6.5, spirit: 2.4, stele: 4.0, ruin: 2.4 };
  for (const s of SPOTS) col(s[0], s[1], s[3] * 0.88, LMH[s[2]] || 4);
  BASES.forEach((b, t) => { const dirs = t ? [[-22, -3], [-1, 1], [3, 22]] : [[-3, -22], [1, -1], [22, 3]]; for (const [dx, dz] of dirs) { const a = Math.atan2(dz, dx), o = Math.asin(8.3 / 20); for (const s of [-1, 1]) { const q = a + s * o, x = b.x + Math.cos(q) * 20.6, z = b.z + Math.sin(q) * 20.6; if (walkSdf(x, z) < 0.35 || Math.max(Math.abs(x), Math.abs(z)) > HALF) continue; col(x, z, 1.9, 5.4); } } }); }
await __cglStage(0.74, '灯彩与旗阵');
// 灯彩：兵线/树梢/殿前的丝灯串 + 地面/水面受光体积（festival 同时往 B 里加灯杆灯串），
// 以及谷外天灯、河面莲灯、喷泉星火（valleyLights）。这两块是原版画面暖光氛围的主体。
const fest = festival(B, foliage.boughs, markers);
root.add(fest.group, B.build());
shared.irradiance.value = fest.volume;
shared.lampPower.value = 0.5;
root.add(valleyLights());
// —— 旗帜（canvas 字幅 + 风摆 shader）——
function bannerMat(color, glyph) { const c = document.createElement('canvas'); c.width = 128; c.height = 384; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 384); gr.addColorStop(0, color[0]); gr.addColorStop(1, color[1]); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.lineTo(128, 0); g.lineTo(128, 330); g.lineTo(64, 384); g.lineTo(0, 330); g.fill(); g.strokeStyle = '#ffd98a'; g.lineWidth = 7; g.beginPath(); g.moveTo(10, 8); g.lineTo(10, 324); g.lineTo(64, 370); g.lineTo(118, 324); g.lineTo(118, 8); g.stroke(); g.fillStyle = '#ffe2a0'; g.font = '700 82px "STKaiti","KaiTi",serif'; g.textAlign = 'center'; g.fillText(glyph, 64, 130); g.lineWidth = 4; g.beginPath(); g.arc(64, 220, 34, 0, 7); g.stroke(); g.beginPath(); g.arc(64, 220, 20, 0, 7); g.stroke(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; const m = new T.MeshStandardMaterial({ map: t, side: T.DoubleSide, alphaTest: 0.5, roughness: 0.75 }); m.onBeforeCompile = (s) => { s.uniforms.uTime = shared.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvec4 bw=instanceMatrix[3]; float dr=(1.-uv.y); transformed.z+=sin(uTime*2.2+bw.x+dr*4.5)*.2*dr; transformed.x+=sin(uTime*1.3+bw.z+dr*2.)*.07*dr;`); }; return m; }
const bg0 = new T.PlaneGeometry(0.95, 2.9, 4, 12); bg0.translate(0, -1.45, 0.14);
for (const [L, m] of [[banB, bannerMat(['#12607e', '#0b3550'], '苍')], [banR, bannerMat(['#a0271c', '#5a120e'], '炎')]]) { const im = new T.InstancedMesh(bg0, m, L.length); L.forEach((p, i) => im.setMatrixAt(i, place(...p))); im.castShadow = true; im.computeBoundingSphere(); root.add(im); }
// —— 地面纹章贴花（mandala）——
function mandala(N, col, seed = 1, ring = 12) { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.translate(N / 2, N / 2); g.scale(N / 1000, N / 1000); g.strokeStyle = col; g.fillStyle = col; g.lineCap = 'round'; const circ = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }; circ(484, 9); circ(466, 3); circ(392, 5); circ(380, 2); circ(250, 6); circ(238, 2); circ(112, 6);
  const rep = (n, f, o = 0) => { for (let i = 0; i < n; i++) { g.save(); g.rotate(((i + o) / n) * Math.PI * 2); f(i); g.restore(); } }; rep(ring * 2, () => { g.lineWidth = 5; g.beginPath(); for (let t = 0; t < 1; t += 0.04) { const a = t * 9, r = 22 * (1 - t * 0.85); g.lineTo(430 + Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); g.beginPath(); g.arc(429, 0, 31, -1, 1); g.stroke(); }); rep(ring, () => { g.lineWidth = 4; g.beginPath(); g.moveTo(255, 0); g.bezierCurveTo(300, 60, 345, 46, 374, 0); g.bezierCurveTo(345, -46, 300, -60, 255, 0); g.stroke(); g.beginPath(); g.moveTo(280, 0); g.lineTo(352, 0); g.stroke(); g.beginPath(); g.arc(316, 0, 11, 0, 7); g.fill(); }); rep(ring, () => { g.lineWidth = 4; g.beginPath(); g.moveTo(258, 0); g.quadraticCurveTo(320, 30, 376, 8); g.stroke(); g.beginPath(); g.arc(300, 0, 5, 0, 7); g.fill(); }, 0.5);
  rep(8, () => { g.lineWidth = 6; g.beginPath(); g.moveTo(118, 0); g.lineTo(176, 26); g.lineTo(232, 0); g.lineTo(176, -26); g.closePath(); g.stroke(); }); rep(8, (i) => { const b = (i * 7 + seed) % 8; for (let k = 0; k < 3; k++) { g.lineWidth = 8; g.beginPath(); if (b & (1 << k)) { g.moveTo(170 + k * 14, -20); g.lineTo(170 + k * 14, 20); } else { g.moveTo(170 + k * 14, -20); g.lineTo(170 + k * 14, -5); g.moveTo(170 + k * 14, 5); g.lineTo(170 + k * 14, 20); } g.stroke(); } }, 0.5); circ(95, 7);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = A.aniso; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return t; }
function mkDecal(t, size, x, z, o = {}) { const g = new T.PlaneGeometry(size, size, 24, 24); g.rotateX(-Math.PI / 2); if (o.ry) g.rotateY(o.ry); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, groundY(p.getX(i) + x, p.getZ(i) + z) + 0.035); g.computeVertexNormals(); const m = new T.Mesh(g, o.mat || new T.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, metalness: 0.85, roughness: 0.36, ...o.m })); m.position.set(x, 0, z); m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); root.add(m); return m; }
const INLAY = { color: 0x6a675f, opacity: 0.4, metalness: 0.1, roughness: 0.7 };
const goldT = mandala(1024, '#ffd27a', 3), darkT = mandala(1024, '#e8a24e', 5, 16);
mkDecal(goldT, 18, -54, 54, { m: INLAY }); mkDecal(darkT, 18, 54, -54, { m: INLAY });
mkDecal(mandala(1024, '#bfb497', 3), 8.2, 0, 0, { ry: Math.PI / 4, m: { color: 0xbfb497, opacity: .52, metalness: .42, roughness: .57 } });
const rbT = mandala(512, '#7df0ff', 2), rrT = mandala(512, '#ff8a5a', 6), rvT = mandala(1024, '#cdb0ff', 4, 14), rcT = mandala(1024, '#9ff4ff', 7, 14);
const glowM = (t, o = 1) => ({ m: { metalness: 0, roughness: 1, color: 0x000000, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: o } });
mkDecal(rbT, 12, -63.5, 63.5, glowM(rbT, .72)); mkDecal(rrT, 12, 63.5, -63.5, glowM(rrT, .72));
mkDecal(rcT, 14.2, DRAGON_PIT.x, DRAGON_PIT.z, glowM(rcT, 0.28)); mkDecal(rvT, 14.2, OVERLORD_PIT.x, OVERLORD_PIT.z, glowM(rvT, 0.28));
for (const c of CAMPS) if (c.type === 'azure' || c.type === 'ember') mkDecal(c.type === 'azure' ? rbT : rrT, 6.4, c.x, c.z, glowM(c.type === 'azure' ? rbT : rrT, 0.24));
await __cglStage(0.82, '宫阙与浮岛');
// —— 宫阙/浮岛/瀑布（精简 buildScenery）——
const SB = new Batch(60); const put = (x, z, ry, s = 1, y = null) => place(x, y ?? groundY(x, z) - 0.3, z, ry, s);
hall(SB, put(55, -80.5, 0, 1.15, 2), 17, 8, 'roofR', 'crysR', 3); hall(SB, put(88, -60, -Math.PI / 2, 1, 1.2), 12, 7, 'roofR', 'crysR', 2); pagoda(SB, put(76, -83, 0, 1.4, 2), 2.6, 6, 'roofR'); pagoda(SB, put(38, -82, 0, 1.1, 2.4), 2.2, 5, 'roofR');
hall(SB, put(-80.5, 53, Math.PI / 2, 1.15, 2), 17, 8, 'roofB', 'crysB', 3); pagoda(SB, put(-83, 71, 0, 1.4, 2), 2.6, 6, 'roofB'); pagoda(SB, put(-81, 34, 0, 1.1, 2.2), 2.2, 5, 'roofB'); arch(SB, put(-74, 24, Math.PI / 2, 1, 2), 5, 5.5, 'roofB'); arch(SB, put(24, -74, 0, 1, 2), 5, 5.5, 'roofR');
bridge(SB, mul(place(-66.2, 0.2, -66.2, Math.PI * 0.25)), 15, 2.2, 1.6); pagoda(SB, put(-20, -80, 0, 1, null), 1.8, 4, 'roofG'); pagoda(SB, put(-84, -20, 0, 1), 1.8, 4, 'roofG'); pagoda(SB, put(82, 14, 0, 1.2), 2, 5, 'roofG');
root.add(SB.build());
{ const colLine = (cx, cz, ry, halfLen, r, h) => { const n = Math.max(1, Math.ceil(halfLen / (r * 0.9)) * 2 + 1), span = Math.max(0, halfLen * 2 - r * 1.6);
    for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * span; col(cx + Math.cos(ry) * t, cz - Math.sin(ry) * t, r, h); } };
  colLine(55, -80.5, 0, 12.0, 6.5, 13); colLine(88, -60, -Math.PI / 2, 8.0, 5.0, 9);
  col(76, -83, 5.2, 14); col(38, -82, 3.5, 12); col(-80.5, 53, 6.5, 13); colLine(-80.5, 53, Math.PI / 2, 12.0, 6.5, 13);
  col(-83, 71, 5.2, 14); col(-81, 34, 3.5, 12); col(-20, -80, 2.7, 9); col(-84, -20, 2.7, 9); col(82, 14, 3.6, 11);
  for (const [ax, az, ary] of [[-74, 24, Math.PI / 2], [24, -74, 0]]) for (const t of [-3.3, 3.3]) col(ax + Math.cos(ary) * t, az - Math.sin(ary) * t, 1.25, 5.6);
  colLine(-66.2, -66.2, Math.PI * 0.25, 7.5, 1.9, 3.6); }
const IB = new Batch(), RI = new Rand(8); const isl = [[-20, 34, -118, 1.4], [38, 44, -135, 2], [-70, 40, -112, 1.6], [92, 36, -108, 1.5], [4, 58, -170, 2.6], [-118, 46, -40, 1.8], [120, 42, 0, 1.8]];
for (const [x, y, z, s] of isl) { const g2 = new T.SphereGeometry(6, 22, 14), p = g2.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), n = RI.r(0.94, 1.06); p.setXYZ(i, a * n, b > 0 ? b * 0.14 : b * (1.1 + Math.pow(Math.max(0, 1 - Math.hypot(a, c) / 6), 1.2) * 0.9) * n, c * n); }
  g2.deleteAttribute('uv'); g2.computeVertexNormals(); IB.add('sand', g2, place(x, y, z, 0, s), 0x9fb08a); pagoda(IB, place(x, y + 0.7 * s, z, 0, s * 0.8), 2, 4, s > 1.7 ? 'roofB' : 'roofG');
  for (let k = 0; k < 3; k++) IB.add('crysB', crystalGeo(0.4, 2.4), place(x + R.r(-3, 3) * s, y - 5 * s, z + R.r(-3, 3) * s, 0, [s, -s, s])); water0.addFall(x + 3 * s, z + 5.2 * s, 2.2 * s, 24 * s, 0, y - 24 * s, 0.6); }
root.add(IB.build({ cast: false }));
water0.addFall(-36, -86, 7, 17, 0.1, 0.5); water0.addFall(-88, -34, 6, 16, Math.PI * 0.5, 0.5); water0.addFall(24, -92, 6, 20, 0, 1);
await __cglStage(0.86, '天穹与远景');
// —— 原版天空穹顶 + 远山云海 + 河流尽头崖瀑（firmament / horizon）——
const cglWarn = [];
const safeAdd = (name, fn) => { try { const r = fn(); if (r) root.add(r); } catch (e) { cglWarn.push(name + ': ' + (e && e.message)); } };
let skyU = null;
if (opts.sky !== false) safeAdd('sky', () => {
  const sky = firmament(noise0);
  skyU = sky.material.uniforms;
  sky.material.uniforms.daylight.value = 1;
  sky.material.uniforms.skyTint.value.setRGB(0.62, 0.76, 0.88);
  root.add(sky);
  root.add(horizon(noise0, sky, foliage));
  return null;
});
// —— 远景浮空城 / 星门漩涡 / 灯鱼灯阵 / 河鱼 / 花丛（citadel / stargates / lumina / shoals / blooms）——
safeAdd('citadel', () => citadel());
// 原版星门：西山月阙/北岭星门 门洞中的青色/绯色涡流 + 金色星盘刻度环（Additive shader，始终可见）
safeAdd('stargates', () => stargates(noise0));
safeAdd('lumina', () => lumina(noise0));
safeAdd('shoals', () => shoals());
safeAdd('blooms', () => blooms(foliage.boughs));
// —— 环境粒子：落樱花瓣 / 萤火（GPU 点精灵，随镜头环绕）——
const focus = new T.Vector3(0, 0, 0);
const animFns = [];
if (opts.ambient !== false) safeAdd('ambient', () => {
  const pts = (n, size, frag, sp, additive) => {
    const g = new T.BufferGeometry(), p = new Float32Array(n * 3), sd = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { p.set([Math.random() * 150 - 75, Math.random() * 18, Math.random() * 150 - 75], i * 3); sd.set([Math.random(), Math.random()], i * 2); }
    g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('seed', new T.BufferAttribute(sd, 2));
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending, uniforms: { time: shared.time, f: { value: focus }, col: { value: new T.Color(1, 1, 1) }, amt: { value: 1 }, px: { value: 900 * CGL_S }, sunCol: shared.sunCol }, vertexShader: `uniform float time,amt,px; uniform vec3 f; attribute vec2 seed; varying vec2 vS; varying float vA; void main(){ vS=seed; vec3 p=position; ${sp} p.xz=mod(p.xz-f.xz+75.,150.)-75.+f.xz; p.y=mod(p.y,18.)+.1; vA=step(seed.y,amt)*smoothstep(0.,1.2,p.y)*smoothstep(18.,13.,p.y); vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=${size}*px/max(1.,-v.z)*(.6+seed.x*.8); }`, fragmentShader: frag });
    const o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; return o;
  };
  const petals = pts(1560, '.2', `varying vec2 vS; varying float vA; uniform vec3 col,sunCol; uniform float time; void main(){ vec2 u=gl_PointCoord-.5; float a=time*(1.+vS.x*2.)+vS.y*30.; u=mat2(cos(a),-sin(a),sin(a),cos(a))*u; u.y/=.35+.5*abs(sin(a*.7)); float d=length(u-vec2(0.,u.x*u.x)); if(d>.42||vA<.05) discard; float L=clamp(dot(sunCol,vec3(.33)),.35,.8); gl_FragColor=vec4(col*L*(.75+vS.x*.4),smoothstep(.42,.3,d)*vA*.9); }`, 'float t=time*(.35+seed.x*.3); p.y=p.y-t*1.5+32.*ceil(t); p.x+=t*2.+sin(time*.9+seed.y*40.)*.8; p.z+=cos(time*.7+seed.x*40.)*.8+t*.6;', false);
  const flies = pts(1240, '.49', `varying vec2 vS; varying float vA; uniform float time; uniform vec3 col; void main(){ float d=length(gl_PointCoord-.5)*2.; float b=pow(max(0.,.5+.5*sin(time*(1.4+vS.x*2.)+vS.y*50.)),3.); float g=exp(-d*d*7.)*b*vA; gl_FragColor=vec4(mix(vec3(1.,.67,.09),vec3(.25,1.,.91),vS.y)*g*2.4,g); }`, 'p.x+=sin(time*.4+seed.y*50.)*1.6; p.y=1.+p.y*.3+sin(time*.6+seed.x*40.)*.6; p.z+=cos(time*.35+seed.x*50.)*1.6;', true);
  petals.material.uniforms.col.value.set(0xffd2e2);
  root.add(petals, flies);
  // —— 蝴蝶群 + 仙鹤群（wingedFlock，GPU 扇翅）——
  const fl = (n, crane, fn, name) => { try { const im = wingedFlock(n, crane); root.add(im); animFns.push((t) => im.userData.update(fn, t, null, null)); } catch (e) { cglWarn.push(name + ': ' + (e && e.message)); } };
  const RB = new Rand(44), home = []; while (home.length < 46) { const x = RB.r(-66, 66), z = RB.r(-66, 66); if (walkSdf(x, z) < 1 && laneDist(x, z) > 0 && riverDist(x, z) > 5) home.push([x, groundY(x, z) + 1, z, RB.r(0, 9)]); }
  fl(home.length, false, (t, i) => { const h = home[i], a = t * 0.5 + h[3]; return place(h[0] + Math.sin(a) * 2 + Math.sin(a * 2.7) * 0.6, h[1] + Math.sin(a * 1.9) * 0.6, h[2] + Math.cos(a * 0.8) * 2, a * 1.3, 0.5); }, 'butterflies');
  fl(18, true, (t, i) => { const g = i % 3, a = t * 0.05 * (1 + g * 0.2) + g * 2 + (i * 0.02), r = 70 + g * 22 + (i % 5) * 3; return place(Math.cos(a) * r, 26 + g * 7 + Math.sin(t + i) * 0.8 + (i % 4), Math.sin(a) * r - 20, -a, 3.6); }, 'cranes');
  return null;
});
await __cglStage(0.91, '塔楼与水晶');
// —— 静态塔（外观完整，水晶悬浮动画在 update）——
function ringGeo(r, w) { const p = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [-0.5, -0.5]].map(([a, b]) => new T.Vector2(r + a * w * 0.5, b * w * 1.5)); const g = new T.LatheGeometry(p, 48).toNonIndexed(); g.computeVertexNormals(); g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; }
const MM = mats();
const towerUnits = [];
const rubT = [0, 1].map((t) => { try { return rubbleGeometry(t); } catch (err) { cglWarn.push('rubbleGeo: ' + (err && err.message)); return null; } });
function hitTowers(lx, lz, ce) { const out = []; const reach = Math.min(4, (ce || 0) * 0.12);
  for (const e of towerUnits) { if (e.dead) continue; const u = e.u, rad = (u.tier === 4 ? 8.5 : 4.2) + reach;
    if (Math.hypot(u.x - lx, u.z - lz) > rad) continue;
    e.dead = true; e.t = 0;
    if (u.tier < 4 && rubT[u.team]) { try { const r = rubT[u.team].clone(); e.g.add(r); r.visible = false; e.rubble = r; } catch (er) { cglWarn.push('rubble: ' + (er && er.message)); } }
    out.push({ id: 'tw' + u.team + '-' + u.lane + u.tier, wx: CGL_O[0] + u.x * CGL_S, wz: CGL_O[2] + u.z * CGL_S, tier: u.tier, team: u.team }); }
  return out; }
for (const u of TOWERS) { const g = new T.Group(); g.position.set(u.x, groundY(u.x, u.z), u.z);
  const cm = u.team ? MM.crysR : MM.crysB, e = { u, g, spin: [] , big: u.tier === 4, dead: false, t: 0 };
  if (u.tier === 4) { const body = crystalBase(u.team).clone(); e.body = body; try { const gd = guardian(u.team); e.guardian = gd; body.add(gd); } catch (err) { cglWarn.push('guardian: ' + (err && err.message)); } g.add(body); const c = new T.Mesh(crystalGeo(1.5, 5.6, 6, 0.42), cm); c.position.y = 2.3; c.castShadow = true; e.core = c; e.coreY = 2.3; g.add(c); try { crown(e); } catch (err) { cglWarn.push('crown: ' + (err && err.message)); }
    for (let i = 0; i < 6; i++) { const s = new T.Mesh(crystalGeo(0.2, 0.9, 5), cm); e.spin.push(s); g.add(s); }
    const r = new T.Mesh(ringGeo(2.55, 0.08), MM.gold); r.position.y = 5; r.castShadow = true; r.geometry.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(r.geometry.attributes.position.count * 3).fill(1), 3)); e.rings = [r]; g.add(r); }
  else { const body = towerGeometry(u.team, u.tier).clone(); e.body = body; g.add(body); const s = 1 + (u.tier - 1) * 0.08, c = new T.Mesh(crystalGeo(0.6, 2.2, 6, 0.4), cm); c.position.y = 5.75 * s; c.castShadow = true; e.core = c; e.coreY = 5.75 * s; g.add(c); try { crown(e); } catch (err) { cglWarn.push('crown: ' + (err && err.message)); }
    for (let i = 0; i < 3; i++) { const q = new T.Mesh(crystalGeo(0.1, 0.42, 5), cm); e.spin.push(q); g.add(q); }
    const r = new T.Mesh(ringGeo(0.98, 0.06), MM.gold); r.position.y = 6.7 * s; r.castShadow = true; e.rings = [r]; g.add(r); }
  root.add(g); towerUnits.push(e); }
// —— 共享 uniform 初始化（irradiance / lampPower 已由 festival 灯彩体积提供）——
shared.time.value = 0;
for (const u of TOWERS) col(u.x, u.z, u.tier === 4 ? 5.5 : 2.4, u.tier === 4 ? 14 : 9, 'tw' + u.team + '-' + u.lane + u.tier);
for (const [i, o] of OBSTACLES.entries()) col(o.x, o.z, o.r + 0.4, 7, 'ob' + i);
await __cglStage(0.96, '灵光流转');
// —— 着色器本地化：把用到的 cameraPosition 换成局部镜头位置（cglCamPos）——
const CGL_CAM_DECL = 'uniform vec3 uCglO; uniform float uCglS; vec3 cglCamPos(){ return (cameraPosition-uCglO)/uCglS; }\n';
root.traverse((o) => {
  const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
  for (const m of ms) {
    if (!m || !m.isShaderMaterial || !m.uniforms || m.__cglLoc) continue;
    let used = false;
    for (const k of ['vertexShader', 'fragmentShader']) {
      const src = m[k];
      if (typeof src === 'string' && src.includes('cglCamPos')) {
        // 已自带局部镜头声明的着色器不要重复注入，否则会触发 GLSL 重定义错误。
        if (!src.includes('uniform vec3 uCglO')) m[k] = CGL_CAM_DECL + src;
        used = true;
      }
    }
    if (used) { m.uniforms.uCglO = shared.cglO; m.uniforms.uCglS = shared.cglS; m.__cglLoc = 1; }
  }
});
// —— 水面环境反射：用游戏渲染器在苍澜上空做一次 CubeCamera 捕获（原版 world.water.capture）——
function captureWater(renderer, scene) {
  if (!renderer || !scene) return false;
  water0.group.visible = false;
  try {
    const c = new T.CubeCamera(0.5, 1600, water0.cubeRT);
    c.position.set(CGL_O[0], CGL_O[1] + 2.2 * CGL_S, CGL_O[2]);
    c.update(renderer, scene);
    water0.mat.uniforms.env.value = water0.cubeRT.texture;
    water0.mat.uniforms.refl.value = 1;
  } finally { water0.group.visible = true; }
  return true;
}
window.__CGL_WARN = cglWarn;
// —— 苍澜夜景（原版 THEMES.star「梦幻星空」）：切 firmament 夜空分支（三层星野/银河星云/极光幕/月面/星盘）
//    + night.hdr 生成场景 IBL + 月夜光照/曝光/雾色；镜头在环谷山原范围内（约 2.4km）自动入夜，离岛还原白昼。 ——
const CGL_NIGHT_THEME = {
  skyTint: [0.055, 0.045, 0.13], daylight: 0,
  sun: 0xd5b3ff, sunI: 3.3, dir: [0.6, 0.73, -0.61],
  env: 0.7, exp: 1.31, lamp: 0.91, wind: 0.8,
};
const CGL_NIGHT_R = 2400; // 夜色覆盖半径（米）= 环谷山原范围，飞出去仍保持夜空
const CGL_NIGHT_R_OFF = 2500;
const CGL_DAY_SKY = [0.62, 0.76, 0.88];
const cglDayShared = { dir: shared.sunDir.value.clone(), col: shared.sunCol.value.clone(), lamp: shared.lampPower.value, wind: shared.wind.value };
let cglNightOn = false, cglNightEnv = null, cglNightLoading = false, cglNightWatch = 0, cglNightTick = 0, cglNightRecapT = 0;
const cglDayEnvState = { saved: false, env: null, envI: 0.6, exp: 1.02 };

// 极简 Radiance .hdr (RGBE RLE) 解码 → 倒置行半浮点 RGBA DataTexture（天空顶在 v=1，供 PMREMGenerator 生成夜空 IBL）
function cglDecodeHDR(buf) {
  const u = new Uint8Array(buf); let p = 0;
  const nl = () => { let s = ''; while (p < u.length && u[p] !== 10) s += String.fromCharCode(u[p++]); p++; return s; };
  let W = 0, H = 0;
  for (let guard = 0; guard < 64 && p < u.length; guard++) {
    const line = nl();
    if (line[0] === '-' && line[1] === 'Y') { const a = line.trim().split(/\s+/); H = +a[1]; W = +a[3]; break; }
  }
  if (!W || !H) throw new Error('hdr header');
  const thf = T.DataUtils && T.DataUtils.toHalfFloat ? T.DataUtils.toHalfFloat.bind(T.DataUtils) : null;
  const out = thf ? new Uint16Array(W * H * 4) : new Float32Array(W * H * 4);
  const scan = new Uint8Array(W * 4);
  for (let y = 0; y < H; y++) {
    if (p + 4 > u.length) break;
    if (u[p] === 2 && u[p + 1] === 2 && (u[p + 2] & 0x80) === 0 && (((u[p + 2] << 8) | u[p + 3]) === W)) {
      p += 4;
      for (let c = 0; c < 4; c++) {
        let x = 0;
        while (x < W) {
          if (p >= u.length) break;
          const n = u[p++];
          if (n > 128) { const cnt = n - 128, v = u[p++]; for (let k = 0; k < cnt && x < W; k++) scan[x++ * 4 + c] = v; }
          else { for (let k = 0; k < n && x < W; k++) scan[x++ * 4 + c] = u[p++]; }
        }
      }
    } else {
      let x = 0, shift = 0;
      while (x < W && p + 4 <= u.length) {
        const r = u[p], g = u[p + 1], b = u[p + 2], e = u[p + 3];
        if (r === 1 && g === 1 && b === 1 && x > 0) {
          const cnt = e << shift, q = (x - 1) * 4;
          for (let k = 0; k < cnt && x < W; k++) { scan[x * 4] = scan[q]; scan[x * 4 + 1] = scan[q + 1]; scan[x * 4 + 2] = scan[q + 2]; scan[x * 4 + 3] = scan[q + 3]; x++; }
          shift += 8; p += 4;
        } else { scan[x * 4] = r; scan[x * 4 + 1] = g; scan[x * 4 + 2] = b; scan[x * 4 + 3] = e; x++; shift = 0; p += 4; }
      }
    }
    const row = (H - 1 - y) * W * 4;
    for (let x = 0; x < W; x++) {
      const e = scan[x * 4 + 3], o = row + x * 4;
      if (e) {
        const f = Math.pow(2, e - 136), r = scan[x * 4] * f, g = scan[x * 4 + 1] * f, b = scan[x * 4 + 2] * f;
        if (thf) { out[o] = thf(r); out[o + 1] = thf(g); out[o + 2] = thf(b); out[o + 3] = thf(1); }
        else { out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = 1; }
      } else {
        if (thf) { out[o] = 0; out[o + 1] = 0; out[o + 2] = 0; out[o + 3] = thf(1); }
        else { out[o] = 0; out[o + 1] = 0; out[o + 2] = 0; out[o + 3] = 1; }
      }
    }
  }
  return { data: out, width: W, height: H, half: !!thf };
}
function cglRecaptureWater() {
  if (cglNightRecapT) clearTimeout(cglNightRecapT);
  cglNightRecapT = setTimeout(() => {
    cglNightRecapT = 0;
    try { const rt = window.__JY_RT__; if (rt && rt.r && rt.scene) captureWater(rt.r, rt.scene); } catch {}
  }, 220);
}
async function cglLoadNightEnv() {
  if (cglNightEnv || cglNightLoading) return;
  cglNightLoading = true;
  try {
    const rt = window.__JY_RT__;
    if (!rt || !rt.r) throw new Error('no renderer');
    const res = await fetch(base + 'hdr/night.hdr');
    if (!res.ok) throw new Error('hdr ' + res.status);
    const hdr = cglDecodeHDR(await res.arrayBuffer());
    const tex = new T.DataTexture(hdr.data, hdr.width, hdr.height, T.RGBAFormat, hdr.half ? T.HalfFloatType : T.FloatType);
    tex.mapping = T.EquirectangularReflectionMapping;
    tex.colorSpace = T.LinearSRGBColorSpace;
    tex.minFilter = T.LinearFilter; tex.magFilter = T.LinearFilter; tex.generateMipmaps = false; tex.flipY = false;
    tex.needsUpdate = true;
    const pm = new T.PMREMGenerator(rt.r);
    try { pm.compileEquirectangularShader && pm.compileEquirectangularShader(); } catch {}
    const envRT = pm.fromEquirectangular(tex);
    try { pm.dispose && pm.dispose(); } catch {}
    tex.dispose();
    cglNightEnv = envRT.texture;
    cglNightEnv.__cglRT = envRT;
    if (cglNightOn && window.__JY_RT__ && window.__JY_RT__.scene) {
      const sc = window.__JY_RT__.scene;
      sc.environment = cglNightEnv; sc.environmentIntensity = CGL_NIGHT_THEME.env;
      cglRecaptureWater();
    }
  } catch (e) { cglWarn.push('nightEnv: ' + ((e && e.message) || e)); }
  cglNightLoading = false;
}
function applyCglNight(on) {
  on = !!on;
  if (cglNightOn === on) return;
  cglNightOn = on;
  window.__CGL_NIGHT = on;
  const th = CGL_NIGHT_THEME;
  if (skyU) {
    skyU.daylight.value = on ? th.daylight : 1;
    const t = on ? th.skyTint : CGL_DAY_SKY;
    skyU.skyTint.value.setRGB(t[0], t[1], t[2]);
  }
  if (on) {
    shared.sunDir.value.set(th.dir[0], th.dir[1], th.dir[2]).normalize();
    shared.sunCol.value.setHex(th.sun).multiplyScalar(th.sunI / 3.9);
    shared.lampPower.value = th.lamp;
    shared.wind.value = th.wind;
  } else {
    shared.sunDir.value.copy(cglDayShared.dir);
    shared.sunCol.value.copy(cglDayShared.col);
    shared.lampPower.value = cglDayShared.lamp;
    shared.wind.value = cglDayShared.wind;
  }
  const rt = window.__JY_RT__;
  if (rt && rt.scene) {
    if (!cglDayEnvState.saved) {
      cglDayEnvState.saved = true;
      cglDayEnvState.env = rt.scene.environment;
      cglDayEnvState.envI = rt.scene.environmentIntensity;
      cglDayEnvState.exp = rt.r ? rt.r.toneMappingExposure : 1.02;
    }
    if (on && cglNightEnv) { rt.scene.environment = cglNightEnv; rt.scene.environmentIntensity = th.env; }
    if (!on) { rt.scene.environment = cglDayEnvState.env; rt.scene.environmentIntensity = cglDayEnvState.envI; }
  }
  if (rt && rt.r) rt.r.toneMappingExposure = on ? th.exp : cglDayEnvState.exp;
  if (on) {
    cglNightTick = performance.now();
    if (cglNightEnv) cglRecaptureWater();
    cglLoadNightEnv();
    if (!cglNightWatch) cglNightWatch = setInterval(() => {
      if (cglNightOn && performance.now() - cglNightTick > 1100) applyCglNight(false);
    }, 300);
  }
}
function setNight(on) { try { applyCglNight(on); } catch (e) { cglWarn.push('night: ' + ((e && e.message) || e)); } }
window.__CGL_NIGHT_FN = setNight;
// —— 每帧更新：时间/植被风/塔水晶悬浮/守护神像/蝴蝶仙鹤 ——
let tt = 0; const dummyCam = { position: new T.Vector3(0, 40, 0) };
function updateCanglan(dt, camera) { tt += dt; shared.time.value = tt;
  // 镜头在环谷山原内（2.4km）保持夜空、离岛 2.5km 才回昼（滞回防抖）；离岛后由看门狗兜底还原
  const rtN = window.__JY_RT__, camN = rtN && rtN.cam && rtN.cam.position;
  if (camN) {
    const ndx = camN.x - CGL_O[0], ndz = camN.z - CGL_O[2], nd2 = ndx * ndx + ndz * ndz;
    const wantNight = cglNightOn ? nd2 < CGL_NIGHT_R_OFF * CGL_NIGHT_R_OFF : nd2 < CGL_NIGHT_R * CGL_NIGHT_R;
    if (wantNight !== cglNightOn) setNight(wantNight);
  }
  if (cglNightOn) {
    cglNightTick = performance.now();
    // 维持夜景环境/曝光（用户中途切画风时也不被 look 覆盖）
    if (cglNightEnv && rtN && rtN.scene) {
      if (rtN.scene.environment !== cglNightEnv) rtN.scene.environment = cglNightEnv;
      rtN.scene.environmentIntensity = CGL_NIGHT_THEME.env;
      if (rtN.r) rtN.r.toneMappingExposure = CGL_NIGHT_THEME.exp;
    }
  }
  const cam = camera || (window.__JY_RT__ && window.__JY_RT__.cam);
  if (cam && cam.position) { const q = cam.position; dummyCam.position.set((q.x - CGL_O[0]) / CGL_S, (q.y - CGL_O[1]) / CGL_S, (q.z - CGL_O[2]) / CGL_S); }
  try { foliage.update(camera || dummyCam); } catch {}
  for (const fn of animFns) { try { fn(tt); } catch {} }
  for (const e of towerUnits) { const u = e.u;
    if (e.dead) { e.t += dt; const k = e.t;
      if (u.tier < 4) {
        if (e.body) { e.body.position.y = -Math.min(7, k * k * 4.5); e.body.rotation.z = Math.min(0.5, k * k * 0.22); }
        if (e.core) e.core.visible = k < 0.25;
        if (e.rubble && k > 0.5) e.rubble.visible = true;
        if (k > 1.3 && e.body) e.body.visible = false;
        for (const s of e.spin) s.visible = false;
        for (const q of e.rings || []) { q.position.y = Math.max(0.4, q.position.y - dt * k * 9); q.rotation.x += dt * 3; q.visible = k < 1.6; }
      } else {
        if (e.core) { e.core.visible = k < 2.2; e.core.scale.setScalar(1 + Math.max(0, k - 1.4) * 0.5 + Math.sin(k * 60) * 0.03 * k); }
        for (const s of e.spin) s.visible = k < 2.2;
        for (const q of e.rings || []) { q.position.y -= dt * Math.max(0, k - 2) * 3; q.visible = q.position.y > 0.6; }
        if (e.guardian) { const phase = u.team * Math.PI; e.guardian.rotation.set(0, phase + .092 * Math.sin(tt * .6), .035 * Math.cos(tt * .84 + phase), 'YXZ'); e.guardian.position.y = .15 * Math.sin(tt * 1.1) + k * k * 1.7; e.guardian.visible = k < 2.12; }
      }
      continue; }
    const f = tt + e.u.x;
    e.core.position.y = e.coreY + Math.sin(f * 1.4) * .12; e.core.rotation.y = f * .5;
    const n = e.spin.length, big = e.big;
    e.spin.forEach((s, i) => { const q = f * (big ? 0.5 : 0.9) + (i / n) * 6.283, RR = big ? 2.5 : 1.05;
      s.position.set(Math.cos(q) * RR, (big ? 4 : e.coreY + 0.5) + Math.sin(f * 2 + i) * 0.2, Math.sin(q) * RR); s.rotation.y = q; });
    if (e.rings) e.rings[0].rotation.set(1.2 + Math.sin(f * 0.3) * 0.2, f * 0.35, 0);
    if (e.guardian) { const phase = e.u.team * Math.PI; e.guardian.rotation.set(0, phase + .092 * Math.sin(tt * .6), .035 * Math.cos(tt * .84 + phase), 'YXZ'); e.guardian.position.y = .15 * Math.sin(tt * 1.1); } } }

__cglReport(1, '洞天已成 · 即将抵达');
return { group: root, shared, height: (x, z) => groundY(x, z), update: updateCanglan, water: water0, atlas, colliders, captureWater, hitTowers, setNight };
}
